// تشغيل الثيم قبل أول رسم — ملف خارجي بدل inline، عشان CSP المفروضة تشتغل بلا unsafe-inline.
try {
  var t = localStorage.getItem('theme');
  var dark = t ? t === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  if (dark) document.documentElement.classList.add('dark');
} catch (e) {}
