'use strict';

const express = require('express');
const multer = require('multer');
const sharp = require('sharp');
const { ObjectId } = require('mongodb');
const { createHash, randomBytes, timingSafeEqual } = require('node:crypto');
const path = require('node:path');

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const SESSION_MS = 8 * 60 * 60 * 1000;

function imageType(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

function limit(max, interval) {
  let count = 0;
  let reset = Date.now() + interval;
  return (req, res, next) => {
    if (Date.now() >= reset) {
      count = 0;
      reset = Date.now() + interval;
    }
    if (++count > max) return res.status(429).json({ error: 'Too many requests. Please try again later.' });
    next();
  };
}

function createApp({ applications, adminKey, origin, secureCookies }) {
  if (typeof adminKey !== 'string' || adminKey.length < 32) throw new Error('ADMIN_KEY must contain at least 32 characters.');
  const parsedOrigin = new URL(origin);
  if (parsedOrigin.origin !== origin || !['http:', 'https:'].includes(parsedOrigin.protocol)) {
    throw new Error('PUBLIC_ORIGIN must be an origin such as https://example.com.');
  }
  if (secureCookies && parsedOrigin.protocol !== 'https:') throw new Error('PUBLIC_ORIGIN must use HTTPS in production.');
  if (!secureCookies && !['localhost', '127.0.0.1', '[::1]'].includes(parsedOrigin.hostname)) {
    throw new Error('HTTP is only permitted for localhost development.');
  }
  const expectedKey = createHash('sha256').update(adminKey).digest();
  const sessions = new Map();
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'"
    });
    next();
  });
  app.use((req, res, next) => {
    if (['POST', 'PATCH', 'DELETE'].includes(req.method) && req.get('origin') !== origin) {
      return res.status(403).json({ error: 'Request origin not allowed.' });
    }
    next();
  });
  app.use(express.json({ limit: '2kb' }));
  app.use(express.static(path.join(__dirname, 'public'), { index: false, dotfiles: 'deny' }));
  app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
  app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 2, fieldSize: 512, parts: 3 }
  });
  const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
  const auth = (req, res, next) => {
    const cookie = (req.get('cookie') || '').split('; ').find(part => part.startsWith('application_admin='));
    const token = cookie?.slice('application_admin='.length);
    const expiry = sessions.get(token);
    if (!expiry || expiry <= Date.now()) {
      if (token) sessions.delete(token);
      return res.status(401).json({ error: 'Please sign in as the administrator.' });
    }
    next();
  };
  const cookieOptions = { httpOnly: true, secure: secureCookies, sameSite: 'strict', path: '/', maxAge: SESSION_MS };

  app.post('/api/applications', limit(20, 60 * 1000), upload.single('photo'), asyncRoute(async (req, res) => {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim() : '';
    const type = req.file && imageType(req.file.buffer);
    if (name.length < 2 || name.length > 120 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !type) {
      return res.status(400).json({ error: 'Enter your name and email and choose a JPEG, PNG or WebP photo.' });
    }
    let photo;
    try {
      photo = await sharp(req.file.buffer, { failOn: 'warning', limitInputPixels: 40000000, pages: 1 })
        .rotate()
        .toFormat({ 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/webp': 'webp' }[type])
        .toBuffer();
    } catch (error) {
      return res.status(400).json({ error: 'The image could not be read. Choose a valid photo under 40 megapixels.' });
    }
    if (photo.length > MAX_IMAGE_BYTES) {
      return res.status(400).json({ error: 'The processed photo is too large. Choose a smaller image.' });
    }
    await applications.insertOne({
      name, email, photo, photoType: type,
      status: 'pending', createdAt: new Date(), reviewedAt: null
    });
    res.status(201).json({ message: 'Your photo was submitted for review. Submission does not mean approval.' });
  }));

  app.post('/api/admin/login', limit(12, 15 * 60 * 1000), (req, res) => {
    const supplied = typeof req.body?.key === 'string' ? req.body.key : '';
    const digest = createHash('sha256').update(supplied).digest();
    if (!timingSafeEqual(expectedKey, digest)) return res.status(401).json({ error: 'Incorrect administrator key.' });
    for (const [token, expiry] of sessions) if (expiry <= Date.now()) sessions.delete(token);
    const token = randomBytes(32).toString('hex');
    sessions.set(token, Date.now() + SESSION_MS);
    res.cookie('application_admin', token, cookieOptions).json({ message: 'Signed in.' });
  });
  app.post('/api/admin/logout', auth, (req, res) => {
    const token = req.get('cookie').split('; ').find(part => part.startsWith('application_admin=')).slice('application_admin='.length);
    sessions.delete(token);
    res.clearCookie('application_admin', { ...cookieOptions, maxAge: undefined });
    res.json({ message: 'Signed out.' });
  });
  app.get('/api/admin/applications', auth, asyncRoute(async (req, res) => {
    const page = Number(req.query.page || 0);
    if (!Number.isSafeInteger(page) || page < 0 || page > 100000) return res.status(400).json({ error: 'Invalid page.' });
    const records = await applications.find({}, { projection: { photo: 0 } }).sort({ _id: -1 }).skip(page * 50).limit(51).toArray();
    res.json({ applications: records.slice(0, 50), hasMore: records.length > 50 });
  }));
  app.get('/api/admin/applications/:id/photo', auth, asyncRoute(async (req, res) => {
    if (!ObjectId.isValid(req.params.id)) return res.status(404).json({ error: 'Application not found.' });
    const record = await applications.findOne({ _id: new ObjectId(req.params.id) }, { projection: { photo: 1, photoType: 1 } });
    if (!record) return res.status(404).json({ error: 'Application not found.' });
    const photo = Buffer.isBuffer(record.photo) ? record.photo : record.photo.value(true);
    const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[record.photoType];
    if (!extension) throw new Error('Stored photo has an invalid type.');
    res.set({ 'Content-Type': record.photoType, 'Content-Disposition': `attachment; filename="application-photo.${extension}"` }).send(photo);
  }));
  app.patch('/api/admin/applications/:id', auth, asyncRoute(async (req, res) => {
    if (!ObjectId.isValid(req.params.id)) return res.status(404).json({ error: 'Application not found.' });
    if (!['approved', 'rejected'].includes(req.body?.status)) return res.status(400).json({ error: 'Select approved or rejected.' });
    const result = await applications.updateOne(
      { _id: new ObjectId(req.params.id) },
      { $set: { status: req.body.status, reviewedAt: new Date() } }
    );
    if (!result.matchedCount) return res.status(404).json({ error: 'Application not found.' });
    res.json({ message: 'Review saved.' });
  }));
  app.delete('/api/admin/applications/:id', auth, asyncRoute(async (req, res) => {
    if (!ObjectId.isValid(req.params.id)) return res.status(404).json({ error: 'Application not found.' });
    const result = await applications.deleteOne({ _id: new ObjectId(req.params.id) });
    if (!result.deletedCount) return res.status(404).json({ error: 'Application not found.' });
    res.json({ message: 'Application and photo deleted.' });
  }));
  app.use((error, req, res, next) => {
    if (error instanceof multer.MulterError) return res.status(400).json({ error: 'Upload one image no larger than 5 MB.' });
    if (error.status === 400 || error.status === 413) return res.status(error.status).json({ error: 'Invalid or oversized request.' });
    console.error('Application service request failed.');
    res.status(500).json({ error: 'The service could not complete your request. Please try again.' });
  });
  return app;
}

module.exports = { createApp };
