// Vercel and the local server both serve browser assets from public/.
const { copyFileSync, mkdirSync } = require('node:fs');

mkdirSync('public/vendor', { recursive: true });
copyFileSync('node_modules/chart.js/dist/chart.umd.js', 'public/vendor/chart.js');
copyFileSync('node_modules/sweetalert2/dist/sweetalert2.all.min.js', 'public/vendor/sweetalert2.js');
