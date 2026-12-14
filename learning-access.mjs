export function canUseLearning(user) {
  return user?.plan === 'inside_yearly' || user?.plan === 'noads_yearly';
}
