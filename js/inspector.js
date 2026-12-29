// ===== Инспектор: выделение, скрытие, свойства детали =====
// По схеме bzview: выделение оверлеем, скрытие через hiddenParts.
window.addEventListener('DOMContentLoaded', () => {
const {scene, camera, renderer, THREE} = window.KK;

const P = {
    panel: document.getElementById('propsPanel'),
    name:  document.getElementById('pName'),
    dims:  document.getElementById('pDims'),
    mat:   document.getElementById('pMat'),
    pos:   document.getElementById('pPos'),
    hide:  document.getElementById('pHide'),
    showAll: document.getElementById('pShowAll'),
    close: document.getElementById('pClose')
};
const pRaycaster = new THREE.Raycaster();
const hiddenParts = new Set();           // uuid скрытых деталей
let pSelected = null;                    // {meshes:[…], label}

const pSelMat = new THREE.LineBasicMaterial({color:0xe8a93c, transparent:true, opacity:0.55, depthTest:false});
const pFillMat = new THREE.MeshBasicMaterial({color:0xe8a93c, transparent:true, opacity:0.11,
    depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2,
    side:THREE.DoubleSide});
const pSelGroup = new THREE.Group();
scene.add(pSelGroup);

function pHighlight(t) {                 // обводка + заливка поверх детали
    pSelGroup.clear();
    t.meshes.forEach(m => {
        m.updateMatrixWorld(true);
        const g = m.geometry;
        const fill = new THREE.Mesh(g, pFillMat);
        fill.applyMatrix4(m.matrixWorld); fill.renderOrder = 900;
        pSelGroup.add(fill);
        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(g, 40), pSelMat);
        edges.applyMatrix4(m.matrixWorld); edges.renderOrder = 901;
        pSelGroup.add(edges);
    });
}

function pMeshLabel(m){ return (m.userData && m.userData.part) || m.name || 'Деталь'; }
function pMeshMatName(m){ return (m.material && m.material.name) || 'не задан'; }
function pMeshArtpose(m){                // позиция: у заглушек — та же, что у панели
    let a = m.userData && m.userData.artpose;
    if (a === undefined || a === null || a === '') a = m.userData && m.userData.part && m.userData.part.artpose;
    return (a === undefined || a === null || a === '') ? '—' : String(a);
}

function pSelect(mesh) {
    pSelected = {meshes:[mesh], label:pMeshLabel(mesh)};
    pHighlight(pSelected);
    const bb = new THREE.Box3().setFromObject(mesh);
    const s = bb.getSize(new THREE.Vector3());
    P.name.textContent = pSelected.label;
    P.dims.textContent = s.x.toFixed(0) + ' × ' + s.y.toFixed(0) + ' × ' + s.z.toFixed(0) + ' мм';
    P.mat.textContent = pMeshMatName(mesh);
    P.pos.textContent = pMeshArtpose(mesh);
    P.panel.style.display = 'block';
    updateShowAllBtn();
}
function pDeselect() {
    pSelGroup.clear();
    pSelected = null;
    P.panel.style.display = 'none';
    updateShowAllBtn();
}
function updateShowAllBtn() {
    P.showAll.style.display = hiddenParts.size ? 'block' : 'none';
    P.showAll.textContent = 'Показать всё (' + hiddenParts.size + ')';
}
P.close.onclick = pDeselect;
P.hide.onclick = () => {
    if (!pSelected) return;
    pSelected.meshes.forEach(m => { hiddenParts.add(m.uuid); m.visible = false; });
    pDeselect();
};
P.showAll.onclick = () => {
    hiddenParts.clear();
    const root = window.KK.current || scene;
    root.traverse(o => { if (o.isMesh) o.visible = true; });
    pSelGroup.visible = false;
    setTimeout(()=>{ pSelGroup.visible = true; }, 0);
};

// ПКМ в браузере открывает меню — глушим на канвасе
renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());

let pDownX = 0, pDownY = 0, pDownBtn = 0;
renderer.domElement.addEventListener('pointerdown', e => { pDownX = e.clientX; pDownY = e.clientY; pDownBtn = e.button; });
renderer.domElement.addEventListener('pointerup', e => {
	if (window.KK.wireMode) return; 
    if (Math.hypot(e.clientX - pDownX, e.clientY - pDownY) > 6) return;   // это было вращение/перенос
    const r = renderer.domElement.getBoundingClientRect();
    pRaycaster.setFromCamera(new THREE.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        -((e.clientY - r.top) / r.height) * 2 + 1), camera);
        const pickable = [];
    const root = window.KK.current || scene;
    root.traverse(o => { if (o.isMesh && o.visible) pickable.push(o); });

    const hits = pRaycaster.intersectObjects(pickable, false);
    if (pDownBtn === 2) {                                   // ПКМ — скрыть
        if (hits.length) {
            hits[0].object.visible = false;
            hiddenParts.add(hits[0].object.uuid);
            if (pSelected && pSelected.meshes[0] === hits[0].object) pDeselect();
            updateShowAllBtn();
        } else {                                            // ПКМ по фону — показать всё
            P.showAll.onclick();
        }
    } else if (hits.length) pSelect(hits[0].object);        // ЛКМ — выделить
    else pDeselect();
});
window.addEventListener('keydown', e => { if (e.key === 'Escape') pDeselect(); });
window.KK.inspector = {
    select: pSelect, deselect: pDeselect,
    hiddenParts: hiddenParts,
    onMeshHidden(mesh){ if (pSelected && pSelected.meshes[0] === mesh) pDeselect(); updateShowAllBtn(); },
    showAll(){ P.showAll.onclick(); }
};

});
