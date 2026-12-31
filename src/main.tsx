import * as THREE from 'three';

// 빌드 경로 확인용 최소 화면(이후 게임 본체로 교체)
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(innerWidth, innerHeight);
document.body.style.margin = '0';
document.body.append(r.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#7fb0c8');
const cam = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 100);
cam.position.set(3, 3, 4);
cam.lookAt(0, 0, 0);
scene.add(new THREE.HemisphereLight('#ffffff', '#556655', 3));
const box = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial({ color: '#d8632a' }));
scene.add(box);
let frames = 0;
r.setAnimationLoop(() => {
  frames++;
  box.rotation.y += 0.01;
  r.render(scene, cam);
});
declare global {
  interface Window {
    __steelSmoke?: () => unknown;
  }
}
window.__steelSmoke = () => ({ frames, webgl: r.getContext().getParameter(r.getContext().VERSION), text: document.title });
