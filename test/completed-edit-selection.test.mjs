import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
const extract=(from,to)=>{const start=source.indexOf(from),end=source.indexOf(to,start);assert.ok(start>=0&&end>start);return source.slice(start,end);};
function workspace(){
 const elements=new Map(),context={file:{},currentGraph:0,selection:{kind:'layers',graph:0,index:0},detailLocation:{graph:0,node:0},completedCapture:null,pickingPattern:true,pickedGraph:0,pickedNodes:new Set([7,8]),cfgSelections:new Map(),
  $:id=>{if(!elements.has(id))elements.set(id,{checked:false,setAttribute(){}});return elements.get(id);},
  layerMarquee:{cancel(){}},document:{body:{classList:{toggle(){}}}},refreshPickedNodes(){},refreshPatternFold(){}};
 context.captureSelections=()=>[...context.cfgSelections].map(([graph,nodes])=>({graph,nodes:[...nodes]}));
 vm.createContext(context);
 vm.runInContext(extract('function setPickingPattern(enabled)','function commitCanvasLayers'),context);
 vm.runInContext(extract('function editTargets()',"$('edit-advanced').onclick"),context);
 const targets=()=>JSON.parse(JSON.stringify(vm.runInContext('editTargets()',context)));
 return {context,targets,finish:()=>vm.runInContext('setPickingPattern(false)',context)};
}
test('Done selection preserves marquee OPs for actual editing instead of using the old detail OP',()=>{
 const w=workspace();w.finish();assert.equal(w.context.pickingPattern,false);
 assert.deepEqual(w.targets(),[{graph:0,node:7},{graph:0,node:8}]);
});
test('restoring a completed tab binds selection to the new view, but legacy tabs keep the explicit OP',()=>{
 const w=workspace();w.finish();w.context.detailLocation={graph:0,node:1};
 w.context.restoreCompletedCapture({completedCapture:true});
 assert.deepEqual(w.targets(),[{graph:0,node:7},{graph:0,node:8}]);
 w.context.restoreCompletedCapture({});assert.deepEqual(w.targets(),[{graph:0,node:1}]);
});
test('active marquee retains precedence over the old detail OP',()=>{
 const w=workspace();assert.deepEqual(w.targets(),[{graph:0,node:7},{graph:0,node:8}]);
});
test('a new explicit OP detail after Done replaces the completed marquee for editing',()=>{
 const w=workspace();w.finish();w.context.detailLocation={graph:0,node:11};assert.deepEqual(w.targets(),[{graph:0,node:11}]);
});
test('a new search result after Done replaces the completed marquee for editing',()=>{
 const w=workspace();w.finish();w.context.detailLocation=null;w.context.selection={kind:'layers',graph:0,index:10};assert.deepEqual(w.targets(),[{graph:0,node:10}]);
});
test('clearing selected OPs after Done never revives the completed marquee',()=>{
 const w=workspace();w.finish();w.context.pickedNodes.clear();assert.deepEqual(w.targets(),[{graph:0,node:0}]);
});
test('completed selection cannot cross a source File or current graph change',()=>{
 const source=workspace();source.finish();source.context.file={};source.context.detailLocation=null;source.context.selection=null;assert.deepEqual(source.targets(),[]);
 const graph=workspace();graph.finish();graph.context.currentGraph=1;graph.context.detailLocation={graph:1,node:0};graph.context.selection=null;assert.deepEqual(graph.targets(),[{graph:1,node:0}]);
});
test('completed grouped selection retains each original graph/node location',()=>{
 const w=workspace();w.context.$('capture-cfg').checked=true;w.context.cfgSelections=new Map([[0,new Set([7])],[1,new Set([8])]]);w.finish();assert.deepEqual(w.targets(),[{graph:0,node:7},{graph:1,node:8}]);
});
