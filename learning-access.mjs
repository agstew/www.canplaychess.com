export function canUseLearning(user) {
  if (user?.plan === 'owner_vip') return true;
  const hasPaidPlan = user?.plan === 'inside_yearly' || user?.plan === 'noads_yearly';
  return Boolean(hasPaidPlan && user?.paypalPaid === true);
}
