// Shows the people concepts. Add ?sheet=styles, heads, friends, raiders, faces, far or turn to the address.
import { Color, DirectionalLight, Fog, Group, HemisphereLight, Mesh, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, Vector3, WebGLRenderer } from 'three';
import { PEOPLE, person } from '../../src/render/people/figures';
import { STYLES } from '../../src/render/people/parts';

const sheet = new URLSearchParams(location.search).get('sheet') ?? 'styles';
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
document.body.append(renderer.domElement);

const scene = new Scene();
const sky = new Color('#bcd8e4');
scene.background = sky;
scene.fog = new Fog(sky, 30, 110);
scene.add(new HemisphereLight('#e6edf8', '#b8aa8c', 2.35));
const sun = new DirectionalLight('#ffe9c8', 2.55);
sun.position.set(-5, 9, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
sun.shadow.normalBias = 0.02;
scene.add(sun);
const ground = new Mesh(new PlaneGeometry(400, 400), new MeshStandardMaterial({ color: '#6b8e42', roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const camera = new PerspectiveCamera(28, innerWidth / innerHeight, 0.1, 300);

const tags: { text: string; small: string; at: Vector3 }[] = [];
function stand(who: Group, x: number, z: number, turn: number, text = '', small = ''): void {
  who.position.set(x, 0, z);
  who.rotation.y = turn;
  scene.add(who);
  if (text) tags.push({ text, small, at: new Vector3(x, -0.12, z) });
}
const look = (from: [number, number, number], to: [number, number, number]) => {
  camera.position.set(...from);
  camera.lookAt(...to);
};

type Name = keyof typeof PEOPLE;
const style = STYLES[(new URLSearchParams(location.search).get('style') ?? 'stout') as keyof typeof STYLES];
const row = (names: readonly (readonly [Name, string, string])[], gap: number) =>
  names.forEach(([name, text, small], i) =>
    stand(person(style, PEOPLE[name]), (i - (names.length - 1) / 2) * gap, 0, name === 'sapper' ? 0.95 : name === 'climber' ? 0.5 : 0.12 - (i - (names.length - 1) / 2) * 0.05, text, small));

if (sheet === 'styles') {
  const words = { stout: ['A: Stout', 'Broad, with bigger heads and hands'], heroic: ['B: Heroic', 'Tall, with more natural proportions'], faceted: ['C: Faceted', 'In between, cut in flat planes'] } as const;
  (Object.keys(STYLES) as (keyof typeof STYLES)[]).forEach((key, i) => {
    stand(person(STYLES[key], PEOPLE.player), (i - 1) * 2.8 - 0.6, 0, 0.15);
    stand(person(STYLES[key], PEOPLE.raider), (i - 1) * 2.8 + 0.6, 0, -0.15);
    tags.push({ text: words[key][0], small: words[key][1], at: new Vector3((i - 1) * 2.8, -0.12, 0) });
  });
  look([0, 1.6, 7.9], [0, 0.82, 0]);
} else if (sheet === 'heads') {
  ([['Before', 0.35], ['Chosen', 0.4375], ['Bigger', 0.48], ['Silly', 0.56]] as const).forEach(([text, head], i) => {
    const size = { ...STYLES.stout, head };
    stand(person(size, PEOPLE.player), (i - 1.5) * 2.3 - 0.52, 0, 0.15);
    stand(person(size, PEOPLE.mason), (i - 1.5) * 2.3 + 0.52, 0, -0.1);
    tags.push({ text, small: `Head ${Math.round((head / 0.35) * 100)}%`, at: new Vector3((i - 1.5) * 2.3, -0.12, 0) });
  });
  look([0, 1.6, 8.2], [0, 0.85, 0]);
} else if (sheet === 'friends') {
  row([['player', 'Player', 'Blue, plume and kite shield'], ['archer', 'Archer', 'Player or guard'], ['guard', 'Guard', 'Wide-brimmed helmet'], ['mason', 'Mason', 'Patches walls']], 1.35);
  look([0, 1.5, 6.3], [0, 1.0, 0]);
} else if (sheet === 'raiders') {
  row([['raider', 'Raider', 'Axe and round shield'], ['raiderArcher', 'Archer', 'Hood and fur'], ['climber', 'Climber', 'Carries a ladder'], ['sapper', 'Sapper', 'TNT on their back'], ['ramCrew', 'Ram crew', 'Big and bare-headed'], ['chief', 'Clan chief', 'Horns and cape']], 1.42);
  look([0, 1.7, 8.1], [0, 0.88, 0]);
} else if (sheet === 'faces') {
  (['player', 'guard', 'mason', 'chief', 'climber'] as const).forEach((name, i) => {
    const who = person(style, PEOPLE[name]);
    stand(who, (i - 2) * 0.86, 0, -(i - 2) * 0.12);
    // Line the faces up, whatever their height.
    who.updateMatrixWorld(true);
    who.position.y = 1.45 - (who.getObjectByName('head')?.getWorldPosition(new Vector3()).y ?? 0);
  });
  look([0, 1.65, 3.5], [0, 1.53, 0]);
} else if (sheet === 'turn') {
  [0, 0.8, 1.6, Math.PI].forEach((turn, i) => stand(person(style, PEOPLE.player), (i - 1.5) * 1.7, 0, turn));
  look([0, 1.6, 6.6], [0, 0.95, 0]);
} else {
  // The size they are in the game: its 75 degree lens on a 720 high window, with the top and bottom cut off.
  camera.fov = (Math.atan((Math.tan((75 * Math.PI) / 360) * innerHeight) / 720) * 360) / Math.PI;
  camera.updateProjectionMatrix();
  const groups = [[9, -0.78, '9 blocks away'], [20, 0.12, '20 blocks away'], [40, 0.82, '40 blocks away']] as const;
  for (const [away, side, text] of groups) {
    (['player', 'raider', 'guard', 'raiderArcher'] as const).forEach((name, i) => stand(person(style, PEOPLE[name]), side * away + (i - 1.5) * 1.9, -away, 0));
    tags.push({ text, small: 'Friend, raider, friend, raider', at: new Vector3(side * away, -0.3, -away) });
  }
  sun.position.set(-5, 14, 6);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, far: 120 });
  look([0, 1.62, 0], [0, 1.1, -20]);
}
renderer.render(scene, camera);
for (const { text, small, at } of tags) {
  const seen = at.clone().project(camera);
  const tag = document.createElement('div');
  tag.className = 'tag';
  tag.style.left = `${(seen.x * 0.5 + 0.5) * innerWidth}px`;
  tag.style.top = `${(0.5 - seen.y * 0.5) * innerHeight + 8}px`;
  tag.append(text);
  const line = document.createElement('small');
  line.textContent = small;
  tag.append(line);
  document.body.append(tag);
}
document.body.dataset.ready = 'yes';
