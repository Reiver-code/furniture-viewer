// ===== Режимы отображения: обычный / каркас / полупрозрачный =====
// Обычный: модель с текстурами + чёрные рёбра видимых граней.
// Каркас: модель скрыта; видимые рёбра — чёрные, скрытые панелями — серые.
// Полупрозрачный: модель с прозрачностью 0.3 + чёрные рёбра поверх.
window.addEventListener('DOMContentLoaded', () => {
function whenKK(cb){ if (window.KK && window.KK.THREE) cb(); else setTimeout(()=>whenKK(cb), 50); }
whenKK(() => {
const {THREE, scene, camera, renderer} = window.KK;
const btn = document.getElementById('modeBtn');

const MODES = ['обычный', 'каркас', 'полупрозрачный'];
let modeIdx = 0;
let wireMode = false;
let ghostMode = false;

const wireRoot = new THREE.Group();
scene.add(wireRoot);

const occlMat = new THREE.MeshBasicMaterial({colorWrite:false, depthWrite:true, side:THREE.DoubleSide});
const grayMat  = new THREE.LineBasicMaterial({color:0xa0a6ad, opacity:0.6, transparent:true, depthTest:false, depthWrite:false});
const blackMat = new THREE.LineBasicMaterial({color:0x16181c, opacity:0.6, transparent:true, depthTest:true, depthWrite:false});

let built = false;
const meshByUuid = new Map();
const parts = new Map();
const origProps = new Map();   // материал -> исходные opacity/transparent/depthWrite/polygonOffset

function buildWire(root){
    wireRoot.clear();
    meshByUuid.clear(); parts.clear();
    root.updateMatrixWorld(true);
    root.traverse(o => {
        if (!o.isMesh) return;
        const edges = new THREE.EdgesGeometry(o.geometry, 40);
        const occ   = new THREE.Mesh(o.geometry, occlMat);
        const gray  = new THREE.LineSegments(edges, grayMat);
        const black = new THREE.LineSegments(edges, blackMat);
        [occ, gray, black].forEach(x => x.applyMatrix4(o.matrixWorld));
        gray.renderOrder = 1;
        black.renderOrder = 2;
        occ.userData.mesh = o;
        gray.userData.mesh = o;
        wireRoot.add(occ); wireRoot.add(gray); wireRoot.add(black);
        meshByUuid.set(o.uuid, o);
        parts.set(o.uuid, {occ, gray, black});
    });
    built = true;
}

function syncVisibility(){
    if (!built) return;
    const insp = window.KK.inspector;
    meshByUuid.forEach((mesh, uuid) => {
        const p = parts.get(uuid);
        if (!p) return;
        const show = mesh.visible && !(insp && insp.hiddenParts.has(uuid));
        p.black.visible = show;                 // рёбра во всех режимах
        p.occ.visible   = show && wireMode;     // заглушки — только в каркасе
        p.gray.visible  = show && wireMode;     // серые скрытые — только в каркасе
    });
}

// включить/выключить полупрозрачность всех материалов модели
function applyGhost(on){
    const root = window.KK.current;
    if (!root) return;
    root.traverse(o => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(m => {
            if (!m) return;
            if (on) {
                if (!origProps.has(m))
                    origProps.set(m, {opacity:m.opacity, transparent:m.transparent, depthWrite:m.depthWrite});
                m.transparent = true; m.opacity = 0.3; m.depthWrite = false; m.needsUpdate = true;
            } else {
                const p = origProps.get(m);
                if (p) { m.opacity = p.opacity; m.transparent = p.transparent; m.depthWrite = p.depthWrite; m.needsUpdate = true; }
            }
        });
    });
}

// сдвиг поверхностей от камеры, чтобы рёбра не мерцали поверх граней
function applyEdgeOffset(on){
    const root = window.KK.current;
    if (!root) return;
    root.traverse(o => {
        if (!o.isMesh) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(m => {
            if (!m) return;
            if (on) {
                if (!origProps.has(m))
                    origProps.set(m, {opacity:m.opacity, transparent:m.transparent, depthWrite:m.depthWrite,
                                      po:m.polygonOffset, pof:m.polygonOffsetFactor, pou:m.polygonOffsetUnits});
                m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 1; m.needsUpdate = true;
            } else {
                const p = origProps.get(m);
                if (p) { m.polygonOffset = p.po; m.polygonOffsetFactor = p.pof; m.polygonOffsetUnits = p.pou; m.needsUpdate = true; }
            }
        });
    });
}

function setMode(idx){
    modeIdx = ((idx % MODES.length) + MODES.length) % MODES.length;
    const name = MODES[modeIdx];
    const wire  = name === 'каркас';
    const ghost = name === 'полупрозрачный';
    wireMode = wire;
    window.KK.wireMode = wire;
    const root = window.KK.current;
    if (root) root.visible = true;
    applyGhost(false);
    applyEdgeOffset(false);
    if (ghost) applyGhost(true);
    if (root) root.visible = !wire;             // в каркасе модель прячем
    if (root && !built) buildWire(root);        // рёбра строим всегда
    wireRoot.visible = true;
    applyEdgeOffset(!wire);                     // в каркасе модель скрыта — сдвиг не нужен
    ghostMode = ghost;
    btn.textContent = 'Режим: ' + name;
    syncVisibility();
}

btn.onclick = () => setMode(modeIdx + 1);
window.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (k === 'w' || k === 'ц') setMode(modeIdx + 1);
});

window.addEventListener('kk-model', () => { built = false; setMode(modeIdx); });
setInterval(syncVisibility, 400);

// клики в каркасном режиме — по линиям (в обычном и полупрозрачном клики обрабатывает инспектор)
const ray = new THREE.Raycaster();
ray.params.Line = {threshold: 3};
let dX = 0, dY = 0, dBtn = 0;
renderer.domElement.addEventListener('pointerdown', e => { dX = e.clientX; dY = e.clientY; dBtn = e.button; });
renderer.domElement.addEventListener('pointerup', e => {
    if (!wireMode) return;
    if (Math.hypot(e.clientX - dX, e.clientY - dY) > 6) return;
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const lines = [];
    wireRoot.traverse(o => { if (o.isLineSegments && o.visible) lines.push(o); });
    const hits = ray.intersectObjects(lines, false);
    const insp = window.KK.inspector;
    if (dBtn === 2) {
        if (hits.length) {
            const mesh = hits[0].object.userData.mesh;
            mesh.visible = false;
            if (insp) { insp.hiddenParts.add(mesh.uuid); insp.onMeshHidden(mesh); }
        } else if (insp) insp.showAll();
    } else if (hits.length) {
        if (insp) insp.select(hits[0].object.userData.mesh);
    } else if (insp) insp.deselect();
});
});
});
