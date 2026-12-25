// www/src/trade_css.js — Feuille de style de la fenêtre de commerce (chaîne CSS, 0 logique), posée par ui_trade.js. Deux panneaux de cuir
// (sa marchandise, le sac du héros) et, entre eux, le marchand toujours visible au-dessus d'une balance qui penche. Pensée pour un petit
// iPhone couché (812 × 375, encoches comprises) ; debout, la balance passe sous les deux panneaux.
export const TRADE_CSS = `.trd{position:fixed;inset:0;z-index:32;display:grid;grid-template-columns:minmax(0,1fr) clamp(216px,30vw,300px) minmax(0,1fr);gap:8px;
padding:var(--pad-t,8px) var(--pad-r,12px) var(--pad-b,10px) var(--pad-l,12px);color:#f1e3c6;font:13px/1.3 Georgia,serif;opacity:0;transition:opacity .2s;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;
background:radial-gradient(ellipse 34% 78% at 50% 26%,rgba(9,6,3,.12),rgba(9,6,3,.78))}
.trd.on{opacity:1}.trd[hidden]{display:none}.trd:not(.on){pointer-events:none}
body.trading .dlg{display:none}body.trading #hud{opacity:0;pointer-events:none}body.trading .hud-toast,body.trading .enc-barks{opacity:0!important}
.trd button{border-image:none;min-height:0;letter-spacing:0;font-variant:normal;text-shadow:none;touch-action:manipulation}.trd button:active{transform:none}
.trd-side{display:flex;flex-direction:column;min-height:0;min-width:0;padding:7px;border-radius:12px;border:1px solid rgba(201,164,92,.42);box-shadow:0 8px 24px #000c,inset 0 0 22px #0009;
background:var(--tx-cuir,none) 0 0/128px,linear-gradient(180deg,rgba(38,29,20,.95),rgba(14,10,7,.95));transition:transform .26s cubic-bezier(.2,.8,.3,1)}
.trd:not(.on) .trd-side.his{transform:translateX(-24px)}.trd:not(.on) .trd-side.mine{transform:translateX(24px)}
.trd-hd{display:flex;align-items:center;gap:7px;height:38px;flex:none;margin-bottom:5px}
.trd-hd h3{flex:1;min-width:0;margin:0;font:600 17px/1 var(--fell,Georgia),serif;color:#f3c86c;letter-spacing:.3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.trd-hd h3 small{display:block;margin-top:3px;font:italic 11px/1 Georgia,serif;color:#b9a37f;letter-spacing:0}.trd-hd h3 small.over{color:#f09a7c}
.trd-face{width:34px;height:34px;flex:none;border-radius:50%;background-size:cover;border:1px solid rgba(201,164,92,.6)}
.trd-cu{display:flex;align-items:center;gap:3px;flex:none;padding:2px 8px 2px 4px;border-radius:12px;background:rgba(0,0,0,.42);border:1px solid rgba(201,164,92,.28);font:600 13px/18px Georgia,serif;color:#f0d28a}.trd-cu svg{width:18px;height:18px}
.trd-x{width:38px;height:38px;flex:none;padding:0;border-radius:50%;border:1px solid #6a5236;background:#1a130c;color:#f0d28a;font:16px/1 Georgia,serif}
.trd-grid{flex:1;min-height:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(50px,1fr));grid-auto-rows:66px;gap:5px;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;-webkit-overflow-scrolling:touch;scrollbar-width:none;padding:1px 1px 6px}
.trd-grid::-webkit-scrollbar{display:none}.trd-grid.fade{-webkit-mask-image:linear-gradient(#000 calc(100% - 22px),#0003);mask-image:linear-gradient(#000 calc(100% - 22px),#0003)}
.trd-c{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:1px;min-width:0;padding:2px 2px 3px;border-radius:8px;border:1px solid #3c3024;border-bottom:2px solid var(--rar,#5a4a36);
background:radial-gradient(circle at 50% 34%,color-mix(in srgb,var(--rar,#5a4a36) 26%,transparent),transparent 68%),linear-gradient(180deg,#241b12,#120d08);color:#f1e3c6;font:12px/1 Georgia,serif;transition:border-color .15s,box-shadow .15s}
.trd-c .inv-ico{font-size:31px}.trd-c small{max-width:100%;font:10px/12px Georgia,serif;color:#c3b08d;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.trd-c em{font:600 12px/13px Georgia,serif;color:#f0d28a}.trd-c em.up::after,.trd-c em.dn::after{content:'▲';margin-left:2px;font-size:8px;color:#e98a6a;vertical-align:1px}.trd-c em.dn::after{content:'▼';color:#9fd08a}.mine .trd-c em.up::after{color:#9fd08a}.mine .trd-c em.dn::after{color:#e98a6a}
.trd-c .n{position:absolute;right:3px;top:3px;padding:0 4px;border-radius:6px;background:rgba(8,6,5,.8);font:11px/14px Georgia,serif;color:#fff}
.trd-c .q{position:absolute;left:-1px;top:-1px;min-width:20px;height:20px;padding:0 4px;border-radius:8px 0 8px 0;background:#e6b450;color:#1c1206;font:700 13px/20px Georgia,serif;text-align:center}.trd-c .q:empty{display:none}
.trd-c.in{border-color:#e6b450;box-shadow:0 0 10px rgba(230,180,80,.35),inset 0 0 12px rgba(230,180,80,.16)}.trd-c.sel{border-color:#fff0c8}
.trd-c.want::before{content:'';position:absolute;left:5px;top:6px;width:7px;height:7px;transform:rotate(45deg);background:#f0c060;box-shadow:0 0 6px #f0c060}.trd-c.want.in::before{display:none}
.trd-c.no{opacity:.46;filter:saturate(.4)}.trd-c.no em{color:#c9b8a0;font-weight:400;font-style:italic}.trd-c.shake{animation:trdsh .24s}@keyframes trdsh{25%{transform:translateX(-3px)}75%{transform:translateX(3px)}}
.trd-none{grid-column:1/-1;align-self:center;padding:16px 8px;text-align:center;font-style:italic;color:#a8926e}
.trd-mid{display:flex;flex-direction:column;justify-content:flex-end;min-height:0;min-width:0;gap:6px}
.trd-who{margin-bottom:auto;padding:2px 4px;text-align:center;text-shadow:0 1px 2px #000,0 0 9px #000,0 0 3px #000}.trd-who h4{margin:0 0 3px;font:600 16px/1.1 var(--fell,Georgia),serif;color:#f3c86c}.trd-who h4 small{margin-left:5px;font:italic 12px Georgia,serif;color:#d2bd98}
.trd-who p{margin:0;font:italic 14px/1.34 Georgia,serif;color:#fbf2e2;text-wrap:balance;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}.trd-who p.new{animation:trdin .35s}@keyframes trdin{from{opacity:0;transform:translateY(4px)}}
.trd-ally{margin-top:3px;font:italic 12.5px/1.25 Georgia,serif;color:#d2bd98;animation:trdin .35s 1.2s backwards}.trd-ally:empty{display:none}
.trd-it{padding:6px 8px;border-radius:10px;border:1px solid rgba(201,164,92,.3);background:rgba(16,11,7,.86)}.trd-it:empty{display:none}
.ti-h{display:flex;align-items:center;gap:7px}.ti-h .inv-ico{font-size:30px}.ti-h div{min-width:0;flex:1}.ti-h b{display:block;font:600 14px/1.15 Georgia,serif;color:var(--rar,#f1e3c6);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ti-h small{display:block;font:11.5px/1.25 Georgia,serif;color:#cdb991}.ti-s{display:flex;flex-wrap:wrap;gap:0 9px;margin-top:3px;font:11.5px/1.35 Georgia,serif;color:#d9c8a6}.ti-s span{white-space:nowrap}.ti-s .up{color:#9fd08a}.ti-s .dn{color:#e98a6a}
.ti-q{display:flex;align-items:center;gap:5px;margin-top:5px}.trd .ti-q button{height:36px;min-width:42px;padding:0 9px;border-radius:9px;border:1px solid #6a5236;background:#231a11;color:#f0d28a;font:17px/1 Georgia,serif}.trd .ti-q button.t{font-size:13px}.ti-q button:disabled{opacity:.32}
.ti-q b{flex:1;text-align:center;font:600 17px/1 Georgia,serif;color:#fff4da}.ti-q b small{font:12px Georgia,serif;color:#b9a37f}
.trd-more{display:flex;flex-wrap:wrap;gap:5px;margin-top:5px}.trd .trd-more button{flex:1 1 auto;min-height:34px;padding:3px 9px;border-radius:9px;border:1px dashed rgba(201,164,92,.55);background:none;color:#e8cf9c;font:italic 12.5px/1.15 Georgia,serif}
.trd-hint{text-align:center;font:italic 12.5px/1.35 Georgia,serif;color:#dcc9a4}.trd-hint i{font-style:normal;color:#f0c060}
.trd-bal{position:relative;height:98px;flex:none}.trd-bal>svg{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible}
.trd-beam{transform-box:view-box;transform-origin:118px 10px;transform:rotate(calc(var(--a,0)*1deg));transition:transform .5s cubic-bezier(.3,1.5,.5,1)}
.trd-pan{position:absolute;top:10px;width:43%;height:78px;transform:translateY(calc(var(--d,0)*1px));transition:transform .5s cubic-bezier(.3,1.5,.5,1);display:flex;flex-direction:column;justify-content:flex-end;align-items:center}
.trd-pan>svg{position:absolute;left:3%;top:0;width:94%;height:54px;opacity:.75}.trd-pan.l{left:0}.trd-pan.r{right:0}.trd-pan .on{display:flex;justify-content:center;gap:2px;width:100%;height:34px;align-items:flex-end}
.trd-pan button{position:relative;width:30px;height:34px;padding:0;border:0;background:none;box-shadow:none}.trd-pan button .inv-ico{font-size:28px;justify-content:center}.trd-pan button i{position:absolute;right:-2px;bottom:-1px;padding:0 3px;border-radius:5px;background:#e6b450;color:#1c1206;font:700 10px/12px Georgia,serif}.trd-pan .plus{align-self:center;font:12px Georgia,serif;color:#e6cf9f}
.trd-pan .dish{width:96%;height:9px;border-radius:0 0 50% 50%/0 0 100% 100%;background:linear-gradient(180deg,#e2b867,#7a5424 70%,#3f2a12);box-shadow:0 2px 5px #000a}
.trd-pan p{margin:3px 0 0;font:12px/14px Georgia,serif;color:#dcc9a4;white-space:nowrap;text-shadow:0 1px 2px #000}.trd-pan p b{color:#f0d28a}
.trd .trd-go{flex:none;display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%;min-height:46px;padding:4px 10px;border-radius:11px;border:1px solid #e0b462;background:linear-gradient(180deg,#8e6526,#573a14);color:#fff3d4;font:600 17px/1.1 var(--fell,Georgia),serif;letter-spacing:.4px;text-shadow:0 1px 2px #000;box-shadow:0 3px 10px #000a,inset 0 1px 0 rgba(255,232,180,.35);transition:filter .15s,background .2s}
.trd .trd-go small{font:italic 11.5px/1.15 Georgia,serif;letter-spacing:0;color:#f3deb0}.trd .trd-go:active{filter:brightness(1.25)}.trd .trd-go:disabled{opacity:1;background:rgba(22,16,10,.9);border-color:#54432e;color:#a8926e;box-shadow:none}.trd .trd-go:disabled small{color:#a8926e}
.trd .trd-go.bad:disabled{color:#f09a7c;border-color:#7d3d2a}.trd .trd-go.loss{background:linear-gradient(180deg,#7a4a1c,#4a2a10);border-color:#d98a4a}
.trd.done .trd-go{animation:trdok .5s}@keyframes trdok{30%{filter:brightness(1.7);transform:scale(1.03)}}
@media (max-aspect-ratio:5/4){.trd{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto;padding-top:26vh}.trd-mid{grid-column:1/-1;grid-row:2}.trd-who{position:absolute;left:12px;right:12px;top:calc(var(--pad-t,8px) + 8px)}}
@media (min-height:520px){.trd-grid{grid-template-columns:repeat(auto-fill,minmax(62px,1fr));grid-auto-rows:76px}.trd-c .inv-ico{font-size:38px}}
@media (prefers-reduced-motion:reduce){.trd,.trd-side,.trd-beam,.trd-pan{transition:none}.trd-c.shake,.trd.done .trd-go,.trd-who p.new{animation:none}}`;
