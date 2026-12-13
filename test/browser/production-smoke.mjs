import {searchPatternRevealRequired,valueShapeRuntimeRequired,softmaxValidationRequired,runtimeSupportRequired} from './release-features.mjs';
import {runtimeSupportFlow} from './runtime-support-flow.mjs';
import {softmaxValidationFlow} from './softmax-validation-flow.mjs';
import {valueShapeRuntimeFlow} from './value-shape-runtime-flow.mjs';
import {searchPatternRevealFlow} from './search-pattern-reveal-flow.mjs';
import {axisTransformValidationRequired} from './release-features.mjs';
import {axisTransformFlow} from './axis-transform-flow.mjs';
import {wireShapeRequired} from './release-features.mjs';
import {wireShapeFlow} from './wire-shape-flow.mjs';
import {deleteShapeRequired} from './release-features.mjs';
import {deleteShapeFlow} from './delete-shape-flow.mjs';
import {assertSharedTimeoutProof} from './shared-timeout-proof.mjs';
import {expandedSelectionRequired} from './release-features.mjs';
import {expandedSelectionFlow} from './expanded-selection-flow.mjs';
import {deleteReconnectRequired} from './release-features.mjs';
import {deleteReconnectFlow} from './delete-reconnect-flow.mjs';
import {browserReleaseFeatures,extendedBroadcastOperators,fontReflowRequired,operatorValidationRequired,quantizationValidationRequired,legacyShapeValidationRequired,partialRuntimeIORequired,graphNavigationRequired,graphFocusNavigationRequired,graphPointerNavigationRequired,graphReadabilityRequired,opIdSelectionRequired,OP_ID_SELECTION_CHECK,opIdDirectExportRequired,OP_ID_DIRECT_EXPORT_CHECK} from './release-features.mjs';
import {runtimePartialIOFlow} from './runtime-partial-io-flow.mjs';
import {operatorValidationFlow} from './operator-validation-flow.mjs';
import {quantizationValidationFlow} from './quantization-validation-flow.mjs';
import {legacyShapeValidationFlow} from './legacy-shape-validation-flow.mjs';
import {broadcastFlow} from './broadcast-flow.mjs';
import {fontRenderFlow,installFontRenderBarrier} from './font-render-flow.mjs';
import {workspaceStorageFlow} from './workspace-storage-flow.mjs';
import {startupRecoveryFlow} from './startup-recovery-flow.mjs';
import {retainedRuntimeInputFlow} from './retained-runtime-input-flow.mjs';
import {runtimeModuleColdFlow,chromiumRuntimeDOMReader} from './runtime-module-cold-flow.mjs';
import {usageGuideFlow} from './usage-guide-flow.mjs';
import {activeComputeFlow} from './active-compute-flow.mjs';
import {runtimeLifecycleFlow} from './runtime-lifecycle-flow.mjs';
import {installRuntimeURLAudit} from './runtime-lifecycle-audit.mjs';
import {OwnedProcessTree,readProcessTable,findOwnedBrowserRoot,waitOwnedProcessExit} from './owned-processes.mjs';
import {randomBytes} from 'node:crypto';
import {demoRuntimeFlow} from './demo-runtime-flow.mjs';
import {fixture} from '../fixture.mjs';
// Isolated hosted CI against the public site; never automate the user's browser.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile,writeFile,mkdtemp,realpath,copyFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {once} from 'node:events';
import {exportPatterns,reusablePattern,parsePatternFile} from '../../src/pattern-library.js';
import {sha256,root,within} from '../../scripts/lib/release-artifact.mjs';
import {resolveLiveCore,readStaticFile,verifyRemoteSnapshot} from '../../scripts/lib/live-site.mjs';
import {verifySite} from '../../scripts/lib/versioned-site.mjs';
import {createStaticServer} from '../../scripts/serve.mjs';
import {keyboardFlow} from './keyboard-flow.mjs';
import {mlirSelectionFlow} from './mlir-selection-flow.mjs';
import {modelEditFlow} from './model-edit-flow.mjs';
import {editWorkspaceFlow} from './edit-workspace-flow.mjs';
import {portableEditFlow} from './portable-edit-flow.mjs';
import {tfliteControlEditFlow} from './tflite-control-edit-flow.mjs';
import {patternDeleteFlow} from './pattern-delete-flow.mjs';
import {modelTabsFlow} from './model-tabs-flow.mjs';
import {editRecoveryFlow} from './edit-recovery-flow.mjs';
import {mlirKeyboardFlow} from './mlir-keyboard-flow.mjs';
import {tfliteRuntimeFlow} from './tflite-runtime-flow.mjs';
import {startupNetworkTrace} from './startup-network-trace.mjs';
assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(process.platform,'linux');
assert.equal(process.env.GITHUB_REPOSITORY,'koviankevin/tflite-explorer');
const expected=process.env.EXPECTED_BUILD;assert.match(expected||'',/^[a-f0-9]{16}$/);
// Immutable older releases remain valid rollback targets. Every new build must
// pass keyboard acceptance; explicit audit also exercises the two old builds.
const keyboardAudit=process.env.KEYBOARD_AUDIT==='true';
if(keyboardAudit){assert.equal(process.env.GITHUB_WORKFLOW,'Public site browser smoke');assert.equal(process.env.GITHUB_REF,'refs/heads/main');}
const keyboardRequired=keyboardAudit||!['163f38ab1dc856e4','017eed149449e951'].includes(expected);
const selectionToolsRequired=!['163f38ab1dc856e4','017eed149449e951','35c75cab9fab0def'].includes(expected);
const editWorkspaceRequired=selectionToolsRequired&&!['f2591e6d3d458f9f','cc9492eba3dff776'].includes(expected);
const portableEditRequired=editWorkspaceRequired&&expected!=='52d46a06925bd391';
const tfliteEditingOnlyRequired=portableEditRequired&&expected!=='c659375441a01f98';
const consolidatedEditorRequired=tfliteEditingOnlyRequired&&expected!=='d182aeed5d8f2901';
const editRecoveryRequired=consolidatedEditorRequired&&expected!=='dbf8955ac378a73a';
const mlirKeyboardRequired=editRecoveryRequired&&expected!=='855f8ca810f04f4d';
let base='https://koviankevin.github.io/tflite-explorer/';const reportPath=path.join(process.env.RUNNER_TEMP,'production-smoke.json');
const report={format:'model-lens-production-smoke',version:1,status:'failed',startedAt:new Date().toISOString(),driverSourceCommit:process.env.GITHUB_SHA,expectedBuild:expected,checks:[],errors:[],workers:[]};
let browser,context,page,readPage,releaseStartup,server,startupTrace,processTree,browserCDP;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const check=name=>{report.checks.push(name);console.log(`PASS ${name}`);};
async function waitFor(fn){const until=Date.now()+30000;while(!await readPage(fn)){if(Date.now()>until)throw Error(`DOM timeout: ${fn}`);await wait(100);}}
async function choose(file,button='#open-model'){const event=page.waitForEvent('filechooser');await page.locator(button).click();await (await event).setFiles(file);}
async function ready(layers){await waitFor(()=>document.querySelector('#model-tabs')?.getAttribute('aria-busy')!=='true'&&document.querySelector('#loading-card').hidden&&document.querySelector('#layer-count').textContent!=='—'&&document.querySelector('#target').getAttribute('aria-busy')==='false');assert.equal(await page.locator('#layer-count').textContent(),String(layers));}
async function close(){
    const worker=page.workers().find(w=>/\/model-worker\.js(?:\?|$)/.test(w.url()));assert.ok(worker);let timer;
    try{const event=Promise.race([once(worker,'close'),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Model worker close timeout.')),5000);})]);await page.locator('#close-model').click();await event;}finally{clearTimeout(timer);}
    assert.equal(await readPage(()=>document.querySelector('#model-file').files.length),0);
}
try{
    report.target='public-production';
    if(process.env.MODEL_LENS_SMOKE_DIRECTORY){
        assert.equal(process.env.GITHUB_WORKFLOW,'Public site browser smoke','A deployment verifier must always inspect public production.');
        const directory=await realpath(process.env.MODEL_LENS_SMOKE_DIRECTORY);assert.ok(within(path.join(root,'test-results'),directory));
        const site=await verifySite(directory,{publicOnly:true}),handler=createStaticServer(directory),mount='/tflite-explorer/';
        assert.equal(site.current.release.buildId,expected);assert.equal(site.siteId,process.env.EXPECTED_SITE_ID);
        server=createServer((req,res)=>{if(!req.url.startsWith(mount)){res.writeHead(404).end();return;}req.url='/'+req.url.slice(mount.length);handler.emit('request',req,res);});server.listen(0,'127.0.0.1');await once(server,'listening');base=`http://127.0.0.1:${server.address().port}${mount}`;report.target='isolated-versioned-snapshot';
        const raw=await readFile(path.join(directory,'site-manifest.json')),coreRaw=await readFile(path.join(directory,site.current.basePath,'release-manifest.json'));
        const verified=await verifyRemoteSnapshot({base,raw,siteId:site.siteId,siteManifestSHA256:sha256(raw),coreManifestSHA256:sha256(coreRaw),coreManifest:JSON.parse(coreRaw)});
        report.staticVerification={status:'passed',siteId:site.siteId,siteManifestSHA256:sha256(raw),files:verified.checks.length,rootEntrySHA256:verified.rootEntrySHA256,checks:verified.checks};
    }
    const temporary=await mkdtemp(path.join(process.env.RUNNER_TEMP,'production-models-'));
    const resolved=await resolveLiveCore({base,expectedBuild:expected,expectedSiteId:process.env.EXPECTED_SITE_ID||''}),{manifest,coreBasePath}=resolved;const features=browserReleaseFeatures(manifest.release.version);const navigation=graphFocusNavigationRequired(manifest.release.version)?'focus':graphNavigationRequired(manifest.release.version);report.graphNavigationRequired=Boolean(navigation);report.graphFocusNavigationRequired=navigation==='focus';report.graphPointerNavigationRequired=graphPointerNavigationRequired(manifest.release.version);report.graphReadabilityRequired=graphReadabilityRequired(manifest.release.version);report.releaseFeatures=features;report.fontReflowRequired=fontReflowRequired(manifest.release.version);report.siteRelease=manifest.release;report.siteId=resolved.site?.siteId??null;report.coreBasePath=coreBasePath;
    const demoEntry=manifest.files.find(f=>f.path==='demo.tflite');assert.ok(demoEntry&&demoEntry.bytes<1024**2);
    const demoResponse=await readStaticFile(base,coreBasePath+'demo.tflite',{maxBytes:demoEntry.bytes}),demoBytes=demoResponse.bytes;assert.equal(demoBytes.length,demoEntry.bytes);assert.equal(sha256(demoBytes),demoEntry.sha256);const demo=path.join(temporary,'demo.tflite');await writeFile(demo,demoBytes,{flag:'wx'});
    const pattern=reusablePattern('Deployment smoke RTR',{nodes:[{alias:'N1',type:'Reshape'},{alias:'N2',type:'Transpose'},{alias:'N3',type:'Reshape'}],edges:[{from:'N1',to:'N2'},{from:'N2',to:'N3'}],induced:true}),patternFile=path.join(temporary,'patterns.json');await writeFile(patternFile,exportPatterns([pattern]),{flag:'wx'});
    const ownershipMarker=randomBytes(16).toString('hex');browser=await chromium.launch({headless:true,env:{...process.env,MODEL_LENS_PHYSICAL_OWNER:ownershipMarker}});const ownedRoot=await findOwnedBrowserRoot(await readProcessTable(),process.pid,ownershipMarker);processTree=new OwnedProcessTree(ownedRoot);report.processOwnership={format:'model-lens-owned-processes',version:1,root:ownedRoot};browserCDP=await browser.newBrowserCDPSession();await browserCDP.send('Target.setDiscoverTargets',{discover:true});report.chromium=browser.version();context=await browser.newContext({viewport:{width:1366,height:768},acceptDownloads:true});await context.addInitScript(installRuntimeURLAudit);if(report.fontReflowRequired)await context.addInitScript(installFontRenderBarrier);
    let markStartupBlocked,startupReleased=false;
    const startupBlocked=new Promise(resolve=>{markStartupBlocked=resolve;});
    const startupHold=new Promise(resolve=>{releaseStartup=()=>{startupReleased=true;resolve();};});
    await context.route('**/*',async route=>{const r=route.request(),url=new URL(r.url());if(['blob:','data:'].includes(url.protocol)){await route.continue();return;}if(r.method()!=='GET'||!r.url().startsWith(base)){report.errors.push('Unexpected external/non-GET request.');await route.abort();}else {if(url.pathname.endsWith('/vendor/netron/zip.js')&&!startupReleased){startupTrace?.hold(r);markStartupBlocked();await startupHold;}await route.continue();}});
    page=await context.newPage();page.setDefaultTimeout(30000);page.on('pageerror',error=>report.errors.push(error.message));page.on('crash',()=>report.errors.push('Page crash.'));page.on('websocket',()=>report.errors.push('Unexpected WebSocket.'));
    startupTrace=startupNetworkTrace(base);page.on('request',r=>startupTrace.request(r));page.on('response',r=>startupTrace.response(r));page.on('requestfinished',r=>startupTrace.finished(r));page.on('requestfailed',r=>startupTrace.failed(r));page.on('console',m=>startupTrace.console(m));
    page.on('worker',worker=>{const item={url:worker.url(),closed:false};report.workers.push(item);worker.on('close',()=>{item.closed=true;});if(/\/model-worker\.js(?:\?|$)/.test(item.url)&&item.url!==new URL(coreBasePath+`src/model-worker.js?v=${expected}`,base).href)report.errors.push('Model worker belongs to another core namespace/build.');});
    const cdp=await context.newCDPSession(page);readPage=async (fn,...args)=>{const value=await cdp.send('Runtime.evaluate',{expression:`(${fn.toString()})(...${JSON.stringify(args)})`,returnByValue:true});if(value.exceptionDetails)throw Error('Read-only DOM observation failed.');return value.result.value;};
    await page.goto(base+'?v='+expected,{waitUntil:'domcontentloaded'});
    const documentBase=new URL(await readPage(()=>document.baseURI));documentBase.search='';documentBase.hash='';assert.equal(documentBase.href,new URL(coreBasePath,base).href,'Actual root HTML must select the expected core namespace.');
    await waitFor(()=>typeof document.querySelector('#welcome-open').onclick==='function');
    let startupTimer;
    try{await Promise.race([startupBlocked,new Promise((_,reject)=>{startupTimer=setTimeout(()=>reject(Error('Graph initialization request was not observed.')),30000);})]);}finally{clearTimeout(startupTimer);}
    await waitFor(()=>typeof document.querySelector('#release-info-button').onclick==='function');
    if(selectionToolsRequired)assert.equal(await readPage(()=>document.querySelector('#autosave-enabled').disabled),true,'Autosave must not accept changes before the session preferences initialize.');
    startupTrace.stop();report.startupNetwork=startupTrace.snapshot();
    await page.locator('#release-info-button').click();await page.getByText(expected,{exact:true}).waitFor();await page.locator('#close-release-info').click();releaseStartup();check('version dialog works during delayed graph initialization at the repository subpath');
    await page.locator('#open-demo').click();await ready(26);await page.locator('#graph-font-size').selectOption('32');await waitFor(()=>document.querySelector('#target').getAttribute('aria-busy')==='false');
    await page.locator('#query').fill('#0');await waitFor(()=>document.querySelector('#result-count').textContent==='1 筆結果');await page.locator('.result-item').click();await waitFor(()=>document.querySelector('#target').getAttribute('aria-busy')==='false'&&document.querySelectorAll('#target .node').length>0);check('public demo, 32px graph, exact layer search and location');
    if(report.fontReflowRequired)report.fontRender=await fontRenderFlow({page,read:readPage,until:waitFor,directory:temporary,check});
    await close();await choose(demo);await ready(26);await page.locator('[data-kind="patterns"]').click();await waitFor(()=>document.querySelector('#result-count').textContent==='4 筆匹配路徑');
    await page.locator('#open-import').click();await choose(patternFile,'#choose-pattern-file');await page.locator('#confirm-import').click();await waitFor(()=>!document.querySelector('#import-dialog').open);await page.locator('#saved-pattern').selectOption(pattern.name);await waitFor(()=>document.querySelector('#result-count').textContent==='4 筆匹配路徑');
    let event=page.waitForEvent('download');await page.locator('#export-pattern').click();let download=await event;assert.equal(await download.failure(),null);const json=path.join(temporary,'pattern-roundtrip.json');await download.saveAs(json);await download.delete();assert.deepEqual(parsePatternFile(await readFile(json,'utf8')),[pattern]);check('native model chooser and native pattern JSON import/export');
    await page.locator('.result-item').first().click();await waitFor(()=>document.querySelector('#target').getAttribute('aria-busy')==='false');event=page.waitForEvent('download');await page.locator('#export-match').click();download=await event;assert.equal(await download.failure(),null);const child=path.join(temporary,'submodel.tflite');await download.saveAs(child);await download.delete();
    await close();await choose(child);await ready(3);await waitFor(()=>document.querySelector('#result-count').textContent==='1 筆匹配路徑');await page.locator('.result-item').click();await waitFor(()=>document.querySelector('#target').getAttribute('aria-busy')==='false'&&document.querySelectorAll('#target .node').length>0);await close();check('actual TFLite submodel download, native reopen, original pattern and worker cleanup');
    if(opIdSelectionRequired(manifest.release.version)){
        await choose(demo);await ready(26);
        await page.locator('#pick-pattern').click();
        await page.locator('#pick-op-ids').click();
        // A rollback can still serve the original OP ID dialog.
        const [major,minor]=manifest.release.version.split('.').map(Number);
        const applyName=major>1||major===1&&minor>=13?'套用並定位':'套用選取';
        const ids=page.locator('#capture-op-ids');
        const apply=page.locator('#apply-op-ids').and(page.getByRole('button',{name:applyName,exact:true}));
        await ids.fill('#0-#1, 2, 1');await apply.click();
        assert.equal(await page.locator('#capture-count').textContent(),'已選取 3 個 layers');
        assert.equal(await page.locator('#save-capture').isEnabled(),true);
        assert.equal(await page.locator('#target .pattern-picked[aria-label^="選取 layer #0 "]').count(),1);
        await page.locator('#pick-op-ids').click();
        for(const [value,message] of [['0-2,999',/不在目前子圖/],['2-0',/寫反了/]]){
            await ids.fill(value);await apply.click();
            assert.match(await page.locator('#capture-op-id-error').textContent(),message);
            assert.equal(await ids.getAttribute('aria-invalid'),'true');
            assert.equal(await page.locator('#capture-count').textContent(),'已選取 3 個 layers');
        }
        await page.locator('#cancel-op-ids').click();
        event=page.waitForEvent('download');await page.locator('#export-submodel').click();
        download=await event;assert.equal(await download.failure(),null);
        const selectedChild=path.join(temporary,'op-id-submodel.tflite');
        await download.saveAs(selectedChild);await download.delete();
        await close();await choose(selectedChild);await ready(3);await close();
        check(OP_ID_SELECTION_CHECK);
    }
    if(opIdDirectExportRequired(manifest.release.version)){
        const source=path.join(temporary,'op-id-large-source.tflite');
        const fixtureFile=fixture({graphCount:1,repeats:200}),bytes=new Uint8Array(fixtureFile.totalBytes);
        bytes.set(fixtureFile.data);await writeFile(source,bytes);
        await choose(source);await ready(601);
        assert.equal(await page.locator('#target .node').count(),0);
        await page.locator('#pick-op-ids').click();
        const ids=page.locator('#capture-op-ids'),direct=page.locator('#export-op-ids');
        assert.equal(await page.locator('#apply-op-ids').isEnabled(),false);
        await ids.fill('10-69,601');await direct.click();
        assert.match(await page.locator('#capture-op-id-error').textContent(),/不在目前子圖/);
        await ids.fill('55-69,10-59,75');
        event=page.waitForEvent('download');await direct.click();
        download=await event;assert.equal(await download.failure(),null);
        const output=path.join(temporary,'op-id-large-child.tflite');
        await download.saveAs(output);await download.delete();
        await page.locator('#export-report-button').click();
        event=page.waitForEvent('download');await page.locator('#download-export-report').click();
        download=await event;assert.equal(await download.failure(),null);
        const receipt=path.join(temporary,'op-id-large-report.json');
        await download.saveAs(receipt);await download.delete();
        const exported=JSON.parse(await readFile(receipt,'utf8'));
        assert.equal(exported.output.layers,61);
        assert.deepEqual(exported.selection.map(row=>row.node),[...Array.from({length:60},(_,i)=>i+10),75]);
        await page.locator('#close-export-report').click();
        await close();await choose(output);await ready(61);await close();
        check(OP_ID_DIRECT_EXPORT_CHECK);
    }
    if(expandedSelectionRequired(manifest.release.version))report.expandedSelection=await expandedSelectionFlow({page,read:readPage,directory:temporary,check});
    if(deleteReconnectRequired(manifest.release.version))report.deleteReconnect=await deleteReconnectFlow({page,read:readPage,directory:temporary,check});
    if(deleteShapeRequired(manifest.release.version))report.deleteShape=await deleteShapeFlow({page,read:readPage,directory:temporary,check});
    if(wireShapeRequired(manifest.release.version))report.wireShape=await wireShapeFlow({page,read:readPage,directory:temporary,check});
    if(searchPatternRevealRequired(manifest.release.version))report.searchPatternReveal=await searchPatternRevealFlow({page,read:readPage,directory:temporary,check});
    if(axisTransformValidationRequired(manifest.release.version))report.axisTransform=await axisTransformFlow({page,read:readPage,base,directory:temporary,check});
    if(valueShapeRuntimeRequired(manifest.release.version))report.valueShapeRuntime=await valueShapeRuntimeFlow({page,read:readPage,directory:temporary,check});
    if(softmaxValidationRequired(manifest.release.version))report.softmaxValidation=await softmaxValidationFlow({page,read:readPage,base,directory:temporary,check});
    if(runtimeSupportRequired(manifest.release.version))report.runtimeSupport=await runtimeSupportFlow({page,read:readPage,base,directory:temporary,check});
    report.keyboardRequired=keyboardRequired;report.keyboardAudit=keyboardAudit;
    report.selectionToolsRequired=selectionToolsRequired;
    if(features.demoRuntime)report.demoRuntime=await demoRuntimeFlow({page,read:readPage,directory:temporary});
    if(keyboardRequired)report.keyboard=await keyboardFlow({page,read:readPage,base,demo,directory:temporary,check,selectionTools:selectionToolsRequired,navigation,pointerNavigation:report.graphPointerNavigationRequired,readability:report.graphReadabilityRequired});
    if(selectionToolsRequired)report.mlirSelection=await mlirSelectionFlow({page,read:readPage,base,directory:temporary,check});
    if(selectionToolsRequired)report.modelEditing=await modelEditFlow({page,read:readPage,base,directory:temporary,check,allowMlir:!tfliteEditingOnlyRequired,workspaceEntry:consolidatedEditorRequired});
    if(editWorkspaceRequired)report.editWorkspace=await editWorkspaceFlow({page,read:readPage,base,directory:temporary,check,allowMlir:!tfliteEditingOnlyRequired,navigation});
    if(portableEditRequired)report.portableEdit=await portableEditFlow({page,read:readPage,base,directory:temporary,check,allowMlir:!tfliteEditingOnlyRequired});
    report.tfliteEditingOnlyRequired=tfliteEditingOnlyRequired;if(tfliteEditingOnlyRequired)report.tfliteControlEdit=await tfliteControlEditFlow({page,read:readPage,base,directory:temporary,check});
    report.consolidatedEditorRequired=consolidatedEditorRequired;if(consolidatedEditorRequired){report.patternDelete=await patternDeleteFlow({page,read:readPage,base,directory:temporary,check});report.modelTabs=await modelTabsFlow({page,read:readPage,base,directory:temporary,check});}report.editRecoveryRequired=editRecoveryRequired;if(editRecoveryRequired)report.editRecovery=await editRecoveryFlow({page,read:readPage,base,directory:temporary,check});
    report.mlirKeyboardRequired=mlirKeyboardRequired;if(mlirKeyboardRequired)report.mlirKeyboard=await mlirKeyboardFlow({page,read:readPage,base,directory:temporary,check,navigation,readability:report.graphReadabilityRequired});
    const broadcastEntry=manifest.files.find(file=>file.path==='src/tflite-broadcast-checks.js');
    const mulValidation=Boolean(broadcastEntry);
    let extraBroadcastOperators=[];
    if(broadcastEntry){
        const {bytes}=await readStaticFile(base,coreBasePath+broadcastEntry.path,{maxBytes:broadcastEntry.bytes});
        assert.equal(bytes.length,broadcastEntry.bytes);
        assert.equal(sha256(bytes),broadcastEntry.sha256);
        extraBroadcastOperators=extendedBroadcastOperators(bytes.toString('utf8'));
    }
    report.addValidationRequired=mulValidation||manifest.files.some(file=>file.path==='src/tflite-add-checks.js');
    report.operatorValidationRequired=operatorValidationRequired(manifest.release.version);
    if(report.operatorValidationRequired)report.operatorValidation=await operatorValidationFlow({page,read:readPage,base,directory:temporary,check,addValidation:report.addValidationRequired,mulValidation});
    report.quantizationValidationRequired=quantizationValidationRequired(manifest.release.version);
    if(report.quantizationValidationRequired)report.quantizationValidation=await quantizationValidationFlow({page,read:readPage,base,directory:temporary,check});
    report.legacyShapeValidationRequired=legacyShapeValidationRequired(manifest.release.version);
    if(report.legacyShapeValidationRequired)report.legacyShapeValidation=await legacyShapeValidationFlow({page,read:readPage,base,directory:temporary,check});
    report.mulValidationRequired=mulValidation;
    for(const operator of ['SUB','DIV','MAXIMUM','MINIMUM']){
        report[operator.toLowerCase()+'ValidationRequired']=extraBroadcastOperators.includes(operator);
    }
    let broadcastWorkers=0;
    for(const operator of ['ADD','MUL',...extraBroadcastOperators]){
        const key=operator.toLowerCase()+'Validation';
        if(!report[key+'Required'])continue;
        const result=await broadcastFlow({page,read:readPage,base,directory:temporary,check,operator});
        report[key]=result;
        broadcastWorkers+=result.modelWorkers;
    }
    report.partialRuntimeIORequired=partialRuntimeIORequired(manifest.release.version);
    if(report.partialRuntimeIORequired)report.runtimePartialIO=await runtimePartialIOFlow({page,read:readPage,base,directory:temporary,check});
    const modelWorkers=report.workers.filter(w=>/\/model-worker\.js(?:\?|$)/.test(w.url)),previousWorkers=tfliteEditingOnlyRequired?27:keyboardRequired?(selectionToolsRequired?(editWorkspaceRequired?27+(report.portableEdit?.modelWorkers||0):21):5):3;assert.equal(modelWorkers.length,previousWorkers+(mlirKeyboardRequired?5:0)+(report.demoRuntime?.modelWorkers||0)+(report.operatorValidation?.modelWorkers||0)+(report.quantizationValidation?.modelWorkers||0)+(report.legacyShapeValidation?.modelWorkers||0)+broadcastWorkers+(report.runtimePartialIO?.modelWorkers||0)+(opIdSelectionRequired(manifest.release.version)?2:0)+(opIdDirectExportRequired(manifest.release.version)?2:0)+(report.expandedSelection?.modelWorkers||0)+(report.deleteReconnect?.modelWorkers||0)+(report.deleteShape?.modelWorkers||0)+(report.wireShape?.modelWorkers||0)+(report.searchPatternReveal?.modelWorkers||0)+(report.axisTransform?.modelWorkers||0)+(report.valueShapeRuntime?.modelWorkers||0)+(report.softmaxValidation?.modelWorkers||0)+(report.runtimeSupport?.modelWorkers||0));assert.ok(modelWorkers.every(w=>w.closed));if(manifest.files.some(f=>f.path==='src/tflite-runtime-worker.js'))report.tfliteRuntime=await tfliteRuntimeFlow({page,read:readPage,base,directory:temporary,check,keyboardInputs:!/^0\.2\.0-preview\.(19|20|21|22)$/.test(manifest.release.version),referenceInputs:!/^0\.2\.0-preview\.(19|20|21|22|23)$/.test(manifest.release.version),precisionInputs:!/^0\.2\.0-preview\.(19|20|21|22|23|24)$/.test(manifest.release.version),shapeInputs:!/^0\.2\.0-preview\.(19|20|21|22|23|24|25)$/.test(manifest.release.version),compositionInputs:!/^0\.2\.0-preview\.(19|20|21|22|23|24|25)$/.test(manifest.release.version),sharedRuntimeModule:manifest.files.some(f=>f.path==='src/runtime-module.js'),inputCleanup:features.inputCleanup});if(manifest.files.some(f=>f.path==='src/usage-guide-ui.js'))report.usageGuide=await usageGuideFlow({page,read:readPage,directory:temporary,check,sharedRuntimeModule:manifest.files.some(f=>f.path==='src/runtime-module.js'),runActiveCompute:manifest.files.some(f=>f.path==='src/model-runtime-workspace-ui.js')?options=>activeComputeFlow({page,read:readPage,directory:temporary,check,...options}):undefined});report.activeComputeRequired=manifest.files.some(f=>f.path==='src/model-runtime-workspace-ui.js')&&manifest.files.some(f=>f.path==='src/usage-guide-ui.js');if(report.activeComputeRequired){report.activeCompute=report.usageGuide?.sharedActiveCompute||await activeComputeFlow({page,read:readPage,directory:temporary,check});if(report.usageGuide?.sharedActiveCompute)report.sharedTimeoutProof=assertSharedTimeoutProof(report.usageGuide,report.activeCompute,{expectedBuild:expected,expectedInfiniteSHA256:report.activeCompute.fixture.infiniteSHA256});}report.runtimeLifecycleRequired=report.activeComputeRequired;if(report.runtimeLifecycleRequired)report.runtimeLifecycle=await runtimeLifecycleFlow({page,read:readPage,cdp,browserCDP,processTree,directory:temporary,check,inputCleanup:features.inputCleanup});assert.deepEqual(report.errors,[]);if(report.activeCompute?.screenshot)await copyFile(path.join(temporary,'active-cpu-timeout.png'),path.join(process.env.RUNNER_TEMP,'production-smoke.png'));else if(report.usageGuide?.screenshot)await copyFile(path.join(temporary,'usage-guide.png'),path.join(process.env.RUNNER_TEMP,'production-smoke.png'));else if(report.tfliteRuntime?.composition?.editorScreenshot)await copyFile(path.join(temporary,'composition-editor.png'),path.join(process.env.RUNNER_TEMP,'production-smoke.png'));report.runtimeModuleColdRequired=manifest.files.some(f=>f.path==='src/runtime-module.js');if(report.runtimeModuleColdRequired)report.runtimeModuleCold=await runtimeModuleColdFlow({browser,base,coreBasePath,buildId:expected,modelFile:demo,modelEntry:demoEntry,createReader:chromiumRuntimeDOMReader});report.runtimeIOTransferRequired=manifest.files.some(f=>f.path==='src/runtime-io.js');if(report.runtimeIOTransferRequired)report.retainedRuntimeInputs=await retainedRuntimeInputFlow({browser,base,coreBasePath,buildId:expected,directory:temporary,createReader:chromiumRuntimeDOMReader});report.startupRecoveryRequired=manifest.files.some(f=>f.path==='src/bootstrap.js');if(report.startupRecoveryRequired)report.startupRecovery=await startupRecoveryFlow({browser,base,coreBasePath,buildId:expected,version:manifest.release.version,modelFile:demo});report.workspaceStorageRequired=features.workspaceStorage;if(report.workspaceStorageRequired)report.workspaceStorage=await workspaceStorageFlow({browser,base,modelFile:demo,directory:temporary});report.status='passed';
}catch(error){if(error.runtimePartialIO)report.runtimePartialIO=error.runtimePartialIO;report.error=error.stack||String(error);if(error.operatorValidation)report.operatorValidation=error.operatorValidation;if(error.quantizationValidation)report.quantizationValidation=error.quantizationValidation;if(error.legacyShapeValidation)report.legacyShapeValidation=error.legacyShapeValidation;if(error.broadcastValidation)report[error.broadcastValidation.key]=error.broadcastValidation.result;if(error.fontRender)report.fontRender=error.fontRender;if(error.workspaceStorage)report.workspaceStorage=error.workspaceStorage;if(error.startupRecovery)report.startupRecovery=error.startupRecovery;if(error.tfliteRuntime)report.tfliteRuntime=error.tfliteRuntime;if(error.demoRuntime)report.demoRuntime=error.demoRuntime;if(error.usageGuide)report.usageGuide=error.usageGuide;if(error.activeCompute)report.activeCompute=error.activeCompute;if(error.runtimeLifecycle)report.runtimeLifecycle=error.runtimeLifecycle;if(error.runtimeModuleCold)report.runtimeModuleCold=error.runtimeModuleCold;if(error.retainedRuntimeInputs)report.retainedRuntimeInputs=error.retainedRuntimeInputs;process.exitCode=1;if(startupTrace&&!report.startupNetwork){startupTrace.stop();report.startupNetwork=startupTrace.snapshot();}if(page)await page.screenshot({path:path.join(process.env.RUNNER_TEMP,'production-smoke.png')}).catch(()=>{});}
finally{
    releaseStartup?.();
    try{await context?.close();if(browser){let timer;try{await Promise.race([browser.close(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Browser close timeout.')),10000);})]);}finally{clearTimeout(timer);}}}catch(error){report.status='failed';report.errors.push(error.message);process.exitCode=1;}
    if(processTree){try{report.processCleanup=await waitOwnedProcessExit(processTree);assert.equal(report.processCleanup.allReaped,true);}catch(error){report.status="failed";report.errors.push(error.message);process.exitCode=1;}}
    if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
    report.finishedAt=new Date().toISOString();await writeFile(reportPath,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,checks:report.checks,error:report.error}));
}
