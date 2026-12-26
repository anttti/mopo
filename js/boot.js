import { boot } from './main.js';

const bar=document.getElementById('bar'),msg=document.getElementById('loadMsg'),load=document.getElementById('load');
const progress=(p,t)=>{bar.style.width=p*100+'%';if(t)msg.textContent=t;if(p>=1){load.remove();window.ready=1}};
const fail=e=>{console.error(e);msg.textContent=/WebGL|context/i.test(e&&e.message)?'This browser has no 3D graphics (WebGL) available. Try another browser, or turn on hardware acceleration.':'The game could not load. Reload the page and try again.'};
const start=d=>Promise.resolve().then(()=>boot(progress,d||{})).catch(fail);
window.claude?.hot?.ready?window.claude.hot.ready(start):start();
