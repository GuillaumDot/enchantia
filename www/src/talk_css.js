// www/src/talk_css.js — Feuille de style du dialogue (chaîne CSS, 0 logique), posée par ui_dialog.js. La réplique est un sous-titre sans fond
// (la scène reste devant) : sa lisibilité tient à l'ombre double du texte et aux deux voiles du bord de l'écran, jamais à une boîte.
export const DLG_CSS = `.dlg{position:fixed;inset:0;z-index:30;pointer-events:none;opacity:0;transition:opacity .25s;display:grid;grid-template-columns:minmax(0,1fr) min(280px,34vw);column-gap:clamp(12px,2.8vw,32px);
align-items:end;padding:max(12px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));color:#f5ebd6;font:15.5px/1.5 Georgia,serif;
background:linear-gradient(to left,rgba(9,6,3,.8),rgba(9,6,3,.46) min(296px,36vw),rgba(9,6,3,0) min(400px,50vw)),linear-gradient(to top,rgba(9,6,3,.78),rgba(9,6,3,.36) 28%,rgba(9,6,3,0) 52%)}
.dlg:has(.dlg-say.pin){background:linear-gradient(to left,rgba(9,6,3,.8),rgba(9,6,3,.46) min(296px,36vw),rgba(9,6,3,0) min(400px,50vw))}
.dlg.on{opacity:1}.dlg[hidden]{display:none}.dlg.on>*{pointer-events:auto}
.dlg-say{position:relative;max-width:62ch;padding:0 4px;background:none;border:0;box-shadow:none}
.dlg.on .ch{transform:none}
.dlg-say.pin{position:absolute;left:0;top:0;width:max-content;max-width:300px;padding:4px 9px 5px;border-radius:9px;background:rgba(14,10,7,.44);box-shadow:0 0 8px 5px rgba(14,10,7,.44);transition:none;will-change:transform}
.dlg-tl{display:none;position:absolute;left:0;top:-1.5px;width:10px;height:3px;transform-origin:0 50%;background:rgba(240,228,205,.55);clip-path:polygon(0 0,100% 50%,0 100%);pointer-events:none}.dlg-say.pin .dlg-tl{display:block}
.dlg-say:not(.wide) .ken,.dlg-say:not(.wide) .dlg-log{display:none}
.dlg-say.pin h4{margin:0 0 1px;padding:0;gap:5px;font-size:13px;line-height:1.2;cursor:pointer}.dlg-say.pin h4 .dlg-face{display:none}.dlg-say.pin h4 img{width:13px;height:13px}.dlg-say.pin h4 small,.dlg-say.pin h4 em{font-size:11.5px}.dlg-say.pin:not(.wide) h4 em{display:none}
.dlg-say h4::after{content:'›';flex:none;margin-left:2px;font:15px/1 Georgia,serif;color:#d6b064;transform:rotate(90deg);transition:transform .2s}.dlg-say.wide h4::after{transform:rotate(-90deg)}
.dlg-say.pin>p{max-height:38vh;padding:0 2px 1px 0;font-size:14px;line-height:1.4}.dlg-say.pin .dlg-side{font-size:13px}.dlg-say.pin .ken{padding-left:0;max-height:24vh;overflow-y:auto}.dlg-say.pin .dlg-log{max-height:18vh}
.dlg h4{margin:0 0 7px;padding-bottom:6px;display:flex;align-items:center;gap:7px;font:600 16px/1.25 var(--fell,Georgia),serif;color:#f3c86c;letter-spacing:.3px;text-shadow:0 1px 2px #000}
.dlg h4 .dlg-face{width:34px;height:34px;border-radius:50%;flex:none;background-size:cover;border:1px solid rgba(201,164,92,.4)}.dlg h4 img{width:17px;height:17px;opacity:.9}.dlg h4 small{color:#c9b490;font:italic 12.5px Georgia,serif;letter-spacing:0}.dlg h4 em{font:12.5px Georgia,serif;color:#e0b462;margin-left:auto}
.dlg-log{display:flex;flex-direction:column;gap:5px;max-height:14vh;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;margin:0 0 8px;padding-right:4px;scrollbar-width:none}
.dlg-log[hidden]{display:none}
.dlg-turn{text-shadow:0 1px 3px #000,0 0 8px #000a;font:13.5px/1.42 Georgia,serif;padding:5px 9px;border-radius:8px;max-width:95%}
.dlg-turn.you{align-self:flex-end;background:none;border-right:2px solid rgba(240,192,96,.65);color:#f3dfba;text-align:right}
.dlg-turn.npc{align-self:flex-start;background:none;border-left:2px solid rgba(201,164,92,.32);color:#c9baa0}
.dlg-turn b{display:block;font:600 10.5px/1.2 sans-serif;letter-spacing:.4px;text-transform:uppercase;color:#cfa968;margin-bottom:2px}
.dlg-say>p{position:relative;margin:0;min-height:1.55em;max-height:34vh;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;-webkit-overflow-scrolling:touch;padding:2px 6px 4px 2px;scrollbar-width:none;font:16.5px/1.5 Georgia,'Times New Roman',serif;color:#f8efe0;text-wrap:pretty;text-shadow:0 1px 3px #000,0 0 10px #000a}
.dlg-say>p.up{-webkit-mask-image:linear-gradient(#0000,#000 1.4em);mask-image:linear-gradient(#0000,#000 1.4em)}
.dlg-say>p.dn{-webkit-mask-image:linear-gradient(#000 calc(100% - 1.8em),#0000);mask-image:linear-gradient(#000 calc(100% - 1.8em),#0000)}
.dlg-say>p.up.dn{-webkit-mask-image:linear-gradient(#0000,#000 1.4em,#000 calc(100% - 1.8em),#0000);mask-image:linear-gradient(#0000,#000 1.4em,#000 calc(100% - 1.8em),#0000)}
.dlg-say>p span{opacity:0;transition:opacity .26s ease-out}.dlg-say>p span.on{opacity:1}
.dlg-side{margin:6px 0 0 2px;padding:3px 9px;border-left:2px solid rgba(150,180,150,.6);font:italic 14.5px/1.4 Georgia,serif;color:#cfdcc4;text-shadow:0 1px 3px #000,0 0 8px #000a;animation:dlgSide .4s ease-out 1.6s both}.dlg-side b{font:600 10.5px/1.2 sans-serif;letter-spacing:.4px;text-transform:uppercase;color:#a9c29a;margin-right:7px}@keyframes dlgSide{from{opacity:0}to{opacity:1}}
.dlg-more{display:inline-flex;align-items:center;gap:5px;margin:6px auto 0;padding:4px 12px;border-radius:999px;background:rgba(240,192,96,.18);border:1px solid rgba(240,192,96,.48);color:#f7d88b;font:600 12.5px/1.2 sans-serif;letter-spacing:.2px;cursor:pointer;user-select:none}
.dlg-more[hidden]{display:none}.dlg-more:active,.dlg-more:hover{background:rgba(240,192,96,.3);color:#fff3d6}
.ch{grid-column:2;display:flex;flex-direction:column;max-height:100%;min-height:0;padding:6px 6px 4px;background:linear-gradient(rgba(201,164,92,.34),rgba(201,164,92,.34)) 6px 0/1px 100% no-repeat;text-shadow:0 1px 2px #000;transform:translateX(12px);transition:transform .28s}
.chl{position:relative;display:flex;flex-direction:column;min-height:0;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;-webkit-overflow-scrolling:touch;scrollbar-width:none;padding:2px 2px 2px 0}.chl.fade{-webkit-mask-image:linear-gradient(#000 calc(100% - 26px),#0000);mask-image:linear-gradient(#000 calc(100% - 26px),#0000)}
.dlg button{position:relative;display:flex;align-items:baseline;gap:8px;flex:none;width:100%;min-height:36px;padding:6px 10px 6px 24px;border:0;border-image:none;border-radius:7px;background:none;box-shadow:none;letter-spacing:0;font-variant:normal;color:#f1e3c6;font:14px/1.3 Georgia,serif;text-align:left;text-shadow:0 1px 2px rgba(0,0,0,.7);transition:background .15s,color .15s}
.dlg button::before{content:'';position:absolute;left:7px;top:calc(50% - 3.5px);width:6px;height:6px;transform:rotate(45deg);border:1px solid rgba(201,164,92,.72);background:#120c07}
.dlg button:active,.dlg button:hover,.dlg button:focus-visible{background:rgba(240,192,96,.18);color:#fff6e0;outline:0}.dlg button:active::before,.dlg button:hover::before,.dlg button:focus-visible::before{background:#f0c060;border-color:#f0c060}
.dlg button[disabled]{opacity:.4}.dlg button.asked{color:#e2cea88c}.dlg button.asked::before{background:rgba(201,164,92,.42)}
.dlg button.hot{color:#f5a788}.dlg button.hot::before{border-color:rgba(242,135,106,.85)}.dlg button.more{color:#d8b36a;font-style:italic}.dlg button.more::before{border-style:dotted}
.dlg button.bye{margin-top:4px;border-top:1px solid rgba(201,164,92,.18);border-radius:0 0 8px 8px;color:#cbb58e;font-style:italic}.dlg button.bye::before{display:none}
.dlg .fam{flex:none;display:flex;flex-direction:column;border-radius:7px}.dlg .fam.open{background:rgba(240,192,96,.08)}.dlg .fi{display:flex;flex-direction:column}.dlg .fi[hidden]{display:none}
.dlg button.fh{color:#f2d79c;letter-spacing:.2px}.dlg button.fh::before,.dlg button.fh:hover::before,.dlg button.fh:active::before,.dlg button.fh:focus-visible::before{content:'›';top:calc(50% - 10px);left:7px;width:auto;height:auto;border:0;background:none;transform:none;font:19px/1 Georgia,serif;color:#d6b064;transition:transform .2s}
.dlg .fam.open>button.fh::before{transform:rotate(90deg)}.dlg button.fh i{margin-left:auto;padding-left:8px;font:11.5px Georgia,serif;color:#d6b064b0}.dlg button.fh.asked{color:#e8d4b088}.dlg button.fh.hot{color:#f5a788}.dlg .fi button{padding-left:36px}.dlg .fi button::before{left:19px}
.dlg button b{min-width:1ch;color:#cfa054;font:11px Georgia,serif}@media (hover:none){.dlg button b{display:none}}
.dlg .ken{position:static;width:auto;max-height:18vh;padding:0 0 6px 41px;background:none;transform:none;font-size:12.5px;color:#dccdb0}.dlg .ken header .kf,.dlg .ken header b{display:none}
.dlg .ken small{font-size:11.5px}.dlg .ken .km{margin:1px 0 3px}.dlg .ken h5{display:inline;margin:0 6px 0 0}.dlg .ken .kb p{display:inline}.dlg .ken .kb p::after{content:'';display:block;height:2px}
@media (max-aspect-ratio:5/4){.dlg{grid-template-columns:minmax(0,1fr);row-gap:8px;align-content:end;background:linear-gradient(to top,rgba(9,6,3,.88),rgba(9,6,3,.52) 56%,rgba(9,6,3,0) 78%)}.dlg-say{max-width:none}.dlg-say>p{max-height:30vh;font-size:16.5px;line-height:1.58}.dlg-log{max-height:12vh}.ch{grid-column:1;max-height:40vh}}
@media (prefers-reduced-motion:reduce){.dlg,.dlg-say,.ch,.dlg-say>p span,.dlg button.fh::before,.dlg-say h4::after{transition:none}}`;
