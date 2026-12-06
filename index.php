<?php
// Serve www.canplaychess.com index.html if Apache defaults to index.php
readfile(__DIR__ . '/index.html');
