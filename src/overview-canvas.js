import {spatialIndex,OverviewCamera} from './overview-layout.js';
import {selectionRectangle} from './pattern-selection.js';
import {overviewLabel,fitOverviewText} from './overview-label.js';
import {navigateGraph,GRAPH_NAVIGATION_HELP} from './graph-navigation.js';
import {connectionIndex,connectionColors} from './connection-focus.js';

// Only this adapter owns Canvas, pointer gestures, spatial queries and camera
// state. The model and export selections remain in the existing model Worker.
export function overviewCanvas(target,layout,{selected=[],activate,capture=()=>{},changed=()=>{}}) {
    const doc=target.ownerDocument,canvas=doc.createElement('canvas'),counter=doc.createElement('output'),accessible=doc.createElement('div');
    const help=`${GRAPH_NAVIGATION_HELP}；Tab 到節點，Enter／Space 操作`;
    canvas.className='overview-canvas';canvas.tabIndex=0;canvas.setAttribute('role','img');canvas.setAttribute('aria-label',`全模型虛擬總覽；拖曳平移，滾輪縮放；${help}`);
    counter.className='overview-viewport-count';counter.setAttribute('aria-live','polite');accessible.className='overview-node-controls';accessible.setAttribute('aria-label','視窗內節點');
    target.replaceChildren(canvas,counter,accessible);target.classList.add('virtual-overview');target.scrollLeft=0;target.scrollTop=0;
    const camera=new OverviewCamera(target.clientWidth,target.clientHeight),nodes=new Map(layout.nodes.map(n=>[n.identifier,n])),nodeIndex=spatialIndex(layout.nodes),edgeIndex=spatialIndex(layout.edges),ctx=canvas.getContext('2d');
    let picked=new Set(selected),captured=new Set(),picking=false,frame=0,destroyed=false,drag=null,lastButtons='',hover=null;
    const connections=connectionIndex(layout.edges);let connectionFocus=true,focusedEdges=connections.focus(picked);
    const selectConnections=ids=>{picked=new Set(ids||[]);focusedEdges=connections.focus(picked);};
    const labels=new WeakMap();
    camera.fit(layout);
    const schedule=()=>{if(!frame && !destroyed)frame=requestAnimationFrame(draw);};
    const rectangle=()=>selectionRectangle(drag.start,drag.last,{left:0,top:0,right:camera.width,bottom:camera.height});
    const inside=rect=>{const a=camera.world(rect.left,rect.top),b=camera.world(rect.right,rect.bottom);if(rect.right<=rect.left || rect.bottom<=rect.top)return[];
        return nodeIndex.query({minX:a.x,minY:a.y,maxX:b.x,maxY:b.y}).filter(n=>n.diagramKind==='operator' && n.maxX>a.x && n.minX<b.x && n.maxY>a.y && n.minY<b.y);};
    const cancel=()=>{const previous=drag;drag=null;if(previous && canvas.hasPointerCapture(previous.id))canvas.releasePointerCapture(previous.id);if(previous)schedule();};
    const choose=(n,keyboard=false)=>{
        // Capture focus must not replace the matched group used by bounded
        // keyboard controls at low zoom. Only the incident-edge focus changes.
        if(picking && n.diagramKind==='operator'){focusedEdges=connections.focus([n.identifier]);schedule();capture([n],{toggle:true});return;}
        selectConnections([n.identifier]);schedule();
        const focused=doc.activeElement,pending=activate(n);
        // Expanding a capsule replaces this Canvas. Restore keyboard focus only
        // when the old control was removed and the user has not moved elsewhere.
        if(keyboard&&pending?.then)pending.then(next=>{if(destroyed&&!focused.isConnected&&(doc.activeElement===doc.body||doc.activeElement===target)&&next?.isConnected&&target.contains(next))next.focus({preventScroll:true});}).catch(()=>{});
    };
    const label=n=>`${n.diagramKind==='pattern'?'展開 pattern':picking&&n.diagramKind==='operator'?'選取 layer':'查看節點'}：${Number.isInteger(n.sourceGraph)?`block/subgraph ${n.sourceGraph} · `:''}${Number.isInteger(n.sourceNode)?`#${n.sourceNode} · `:''}${(n.diagramKind==='pattern'?n.name:n.type?.name) || n.name || n.identifier} · ${n.identifier}`;
    const draw=()=>{frame=0;if(destroyed)return;const ratio=Math.min(devicePixelRatio || 1,2),width=target.clientWidth,height=target.clientHeight;
        if(width!==camera.width || height!==camera.height){cancel();camera.pan((width-camera.width)/2,(height-camera.height)/2);camera.width=width;camera.height=height;}
        if(canvas.width!==Math.round(width*ratio) || canvas.height!==Math.round(height*ratio)){canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);}
        ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,width,height);ctx.translate(camera.x,camera.y);ctx.scale(camera.zoom,camera.zoom);
        const bounds=camera.bounds(80),visible=nodeIndex.query(bounds),edges=edgeIndex.query(bounds),detail=layout.font*camera.zoom>=7,box=drag?.mode==='box' && drag.moved?rectangle():null,preview=new Set((box?inside(box):[]).map(n=>n.identifier));
        for(const group of layout.groups){if(group.x>bounds.maxX || group.y>bounds.maxY || group.x+group.width<bounds.minX || group.y+group.height<bounds.minY)continue;ctx.fillStyle='#edf3ed55';ctx.fillRect(group.x,group.y,group.width,group.height);ctx.strokeStyle='#b9c9bd';ctx.lineWidth=1/camera.zoom;ctx.strokeRect(group.x,group.y,group.width,group.height);if(detail){ctx.fillStyle='#53695d';ctx.font=`${layout.font}px sans-serif`;ctx.fillText(group.name,group.x+10,group.y+layout.font+4);}}
        const focus=connectionFocus&&focusedEdges.size>0;
        const drawEdge=(e,kind)=>{const p=e.points;ctx.beginPath();ctx.moveTo(p[0].x,p[0].y);if(e.route==='side'){for(let i=1;i<p.length;i++)ctx.lineTo(p[i].x,p[i].y);}else if(detail)ctx.bezierCurveTo(p[1].x,p[1].y,p[2].x,p[2].y,p[3].x,p[3].y);else ctx.lineTo(p[3].x,p[3].y);
            const color=kind?connectionColors[kind]:e.kind==='control'?'#377cac':'#80988b';
            if(kind){ctx.strokeStyle='#fff';ctx.lineWidth=7/camera.zoom;ctx.stroke();}
            ctx.globalAlpha=focus&&!kind ? .18 : 1;ctx.strokeStyle=color;ctx.lineWidth=(kind?3:e.kind==='control'?1.8:1)/camera.zoom;ctx.setLineDash(e.kind==='control'&&(detail||kind)?[6/camera.zoom,4/camera.zoom]:[]);ctx.stroke();ctx.setLineDash([]);
            if(detail||kind){const end=p.at(-1),before=p.at(-2),angle=Math.atan2(end.y-before.y,end.x-before.x),length=6/camera.zoom;ctx.beginPath();ctx.moveTo(end.x,end.y);ctx.lineTo(end.x-length*Math.cos(angle-.45),end.y-length*Math.sin(angle-.45));ctx.lineTo(end.x-length*Math.cos(angle+.45),end.y-length*Math.sin(angle+.45));ctx.closePath();ctx.fillStyle=color;ctx.fill();}ctx.globalAlpha=1;
        };
        for(const edge of edges)if(!focus||!focusedEdges.has(edge))drawEdge(edge,0);
        if(focus)for(const edge of edges){const kind=focusedEdges.get(edge);if(kind)drawEdge(edge,kind);}
        const focused=accessible.contains(doc.activeElement)?doc.activeElement.dataset.overviewNode:null;
        for(const n of visible){const match=picked.has(n.identifier),selected=picking && (captured.has(n.identifier)!==preview.has(n.identifier));ctx.fillStyle=selected?'#c8f0dc':match?'#ffe08a':n.diagramKind==='pattern'?'#18745d':n.diagramKind==='operator'?'#f5faf4':'#e6edf3';ctx.fillRect(n.x,n.y,n.width,n.height);ctx.strokeStyle=selected?'#18745d':match?'#a44700':n.diagramKind==='pattern'?'#0b5341':'#7f9889';ctx.lineWidth=(selected?4:match?3:1)/camera.zoom;ctx.strokeRect(n.x,n.y,n.width,n.height);
            if(n.identifier===focused){const gap=5/camera.zoom;ctx.strokeStyle='#164c89';ctx.lineWidth=3/camera.zoom;ctx.strokeRect(n.x-gap,n.y-gap,n.width+2*gap,n.height+2*gap);}
            if(detail){ctx.save();ctx.beginPath();ctx.rect(n.x+6,n.y+4,n.width-12,n.height-8);ctx.clip();ctx.fillStyle=n.diagramKind==='pattern'&&!match?'#fff':'#193b2b';
                let text=labels.get(n);if(!text){const value=overviewLabel(n);ctx.font=`600 ${layout.font}px sans-serif`;const title=fitOverviewText(ctx,value.title,n.width-24);ctx.font=`${Math.max(12,layout.font*.72)}px sans-serif`;text={title,info:fitOverviewText(ctx,value.info,n.width-24)};labels.set(n,text);}
                ctx.font=`600 ${layout.font}px sans-serif`;ctx.fillText(text.title,n.x+12,n.y+layout.font+10);ctx.font=`${Math.max(12,layout.font*.72)}px sans-serif`;ctx.fillText(text.info,n.x+12,n.y+n.height-12);ctx.restore();}
        }
        // A screen reader gets a bounded set of real controls, not a 20k-node
        // DOM. Search can always focus any off-screen occurrence by identifier.
        const buttons=(detail?visible.filter(n=>picked.has(n.identifier)).concat(visible.filter(n=>!picked.has(n.identifier))):visible.filter(n=>picked.has(n.identifier))).slice(0,100),signature=picking+'|'+buttons.map(n=>n.identifier).join('|');
        if(signature!==lastButtons && !accessible.contains(doc.activeElement)){lastButtons=signature;accessible.replaceChildren(...buttons.map(n=>{const button=doc.createElement('button');button.dataset.overviewNode=n.identifier;button.dataset.overviewKind=n.diagramKind || '';button.onfocus=()=>{cancel();camera.focus([n]);schedule();};button.onclick=e=>choose(n,e?.detail===0);return button;}));}
        for(const button of accessible.children){const node=nodes.get(button.dataset.overviewNode),text=label(node);if(button.textContent!==text){button.textContent=text;button.title=text;}if(picking&&node.diagramKind==='operator')button.setAttribute('aria-pressed',String(captured.has(button.dataset.overviewNode)));else button.removeAttribute('aria-pressed');}
        if(box){ctx.setTransform(ratio,0,0,ratio,0,0);ctx.fillStyle='#18745d22';ctx.fillRect(box.left,box.top,box.right-box.left,box.bottom-box.top);ctx.strokeStyle='#18745d';ctx.lineWidth=2;ctx.strokeRect(box.left,box.top,box.right-box.left,box.bottom-box.top);ctx.font='14px sans-serif';ctx.fillStyle='#103d30';ctx.fillText(`框選 ${preview.size} 個 layers`,box.left+6,box.top+18);}
        canvas.dataset.selectionCount=String(captured.size);canvas.dataset.marqueeCount=String(preview.size);
        canvas.dataset.renderedNodes=String(visible.length);canvas.dataset.totalNodes=String(layout.nodes.length);canvas.dataset.renderedEdges=String(edges.length);canvas.dataset.zoom=String(camera.zoom);canvas.dataset.panX=String(camera.x);canvas.dataset.panY=String(camera.y);canvas.dataset.focusedNode=focused || '';
        canvas.dataset.focusedEdges=String(focus?focusedEdges.size:0);
        const percent=camera.zoom*100,zoomLabel=(percent<.1?percent.toPrecision(2):percent.toFixed(1))+'%';
        const count=`${visible.length.toLocaleString()} / ${layout.nodes.length.toLocaleString()} 節點`;
        // Keep the centered selection and the drag rectangle unobstructed.
        counter.hidden=!!box;
        counter.textContent=picking ? `${count} · ${zoomLabel}` :
            `視窗繪製 ${count} · ${edges.length.toLocaleString()} 連線 · ${zoomLabel}${detail?'':' · 縮放可看 OP 名稱'} · WASD／方向鍵移圖，Shift 加速，Q／E 縮放${doc.activeElement===canvas?' · Tab 到節點，Enter／Space 操作':''}`;
        changed({visible:visible.length,total:layout.nodes.length,zoom:camera.zoom});
    };
    const point=e=>{const r=canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};};
    const hit=p=>{const v=camera.world(p.x,p.y);return nodeIndex.query({minX:v.x,maxX:v.x,minY:v.y,maxY:v.y}).at(-1);};
    canvas.addEventListener('wheel',e=>{e.preventDefault();cancel();const p=point(e);camera.zoomAt(Math.exp(-Math.max(-200,Math.min(200,e.deltaY))*.006),p.x,p.y);schedule();},{passive:false});
    canvas.addEventListener('pointerdown',e=>{if(e.button!==0 || drag)return;e.preventDefault();canvas.focus();const p=point(e);drag={id:e.pointerId,start:p,last:p,moved:false,mode:picking && e.pointerType!=='touch' && !e.altKey?'box':'pan'};canvas.setPointerCapture(e.pointerId);});
    canvas.addEventListener('pointermove',e=>{const p=point(e);if(drag && e.pointerId===drag.id){if(Math.hypot(p.x-drag.start.x,p.y-drag.start.y)>5)drag.moved=true;if(drag.moved && drag.mode==='pan')camera.pan(p.x-drag.last.x,p.y-drag.last.y);drag.last=p;if(drag.moved)schedule();}else{const n=hit(p);if(n?.identifier!==hover){hover=n?.identifier;canvas.title=n?`${n.name}\n${n.type?.name || ''}\n${n.identifier}`:picking?'拖曳框選，Alt＋拖曳平移；僅選取原始 OP':'拖曳平移，滾輪縮放，雙擊空白顯示全圖';canvas.style.cursor=picking?'crosshair':n?'pointer':'grab';}}});
    canvas.addEventListener('pointerup',e=>{if(!drag || drag.id!==e.pointerId)return;drag.last=point(e);const moved=drag.moved,mode=drag.mode,hits=moved&&mode==='box'?inside(rectangle()):null;cancel();if(hits){capture(hits,{toggle:true});return;}if(!moved){const n=hit(point(e));if(n)choose(n);}});
    canvas.addEventListener('pointercancel',cancel);canvas.addEventListener('lostpointercapture',cancel);
    canvas.addEventListener('dblclick',e=>{if(!hit(point(e)))controller.fit();});
    const navigate=(e,activatePicked)=>{
        if(navigateGraph(e,{pan(x,y){cancel();camera.pan(-x,-y);schedule();},zoom:factor=>controller.zoom(factor),fit:()=>controller.fit()}))return;
        if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||!['Enter',' '].includes(e.key))return;
        if(activatePicked){const n=nodes.get([...picked][0]);if(n)choose(n,true);e.preventDefault();}e.stopPropagation();
    };
    canvas.addEventListener('keydown',e=>navigate(e,true));accessible.addEventListener('keydown',e=>navigate(e,false));canvas.addEventListener('focus',schedule);canvas.addEventListener('blur',schedule);
    accessible.addEventListener('keyup',e=>{if(e.key==='Enter'||e.key===' ')e.stopPropagation();});
    const escape=e=>{if(e.key==='Escape' && drag){cancel();e.preventDefault();e.stopImmediatePropagation();}};
    doc.addEventListener('keydown',escape,true);doc.addEventListener('scroll',cancel,true);doc.defaultView.addEventListener('blur',cancel);doc.defaultView.addEventListener('resize',cancel);
    const observer=new ResizeObserver(schedule);observer.observe(target);
    accessible.addEventListener('focusout',schedule);
    const controller={
        get zoomValue(){return camera.zoom;},
        pan(x,y){cancel();camera.pan(-x,-y);schedule();},
        snapshot(){const center=camera.world(camera.width/2,camera.height/2);return {kind:'canvas',zoom:camera.zoom,x:center.x,y:center.y};},
        restore(state){cancel();camera.zoom=state.zoom;camera.x=camera.width/2-state.x*camera.zoom;camera.y=camera.height/2-state.y*camera.zoom;schedule();},
        select(ids){selectConnections(ids);schedule();},
        setConnectionFocus(value){connectionFocus=value;schedule();},
        focus(ids,zoom){cancel();const selected=ids.map(id=>nodes.get(id)).filter(Boolean);selectConnections(ids);camera.focus(selected,zoom);schedule();},
        zoom(factor){cancel();camera.zoomAt(factor);schedule();},
        fit(){cancel();camera.fit(layout);schedule();},
        setPicking(enabled,ids=[]){cancel();picking=enabled;captured=new Set(ids);canvas.style.cursor=picking?'crosshair':'grab';canvas.setAttribute('aria-label',picking?`圈選 pattern；拖曳框選原始 OP，Alt＋拖曳平移；${help}，Esc 取消選框`:`全模型虛擬總覽；拖曳平移，滾輪縮放；${help}`);schedule();},
        visibleLayers(){return inside({left:0,top:0,right:camera.width,bottom:camera.height});},
        dispose(){cancel();destroyed=true;observer.disconnect();cancelAnimationFrame(frame);doc.removeEventListener('keydown',escape,true);doc.removeEventListener('scroll',cancel,true);doc.defaultView.removeEventListener('blur',cancel);doc.defaultView.removeEventListener('resize',cancel);target.classList.remove('virtual-overview');target.replaceChildren();}
    };
    schedule();return controller;
}
