// 坐标为总平面示意的模型单位，Y 轴为高度。项目键复用项目台账 ID。
export const airportViewSize = { width: 1920, height: 1080 }
export const airportZoomLimits = { min: 1, max: 7 }
export const airportTopView = { yaw: 0, pitch: Math.PI / 2 }
export const airportHomeView = {
  yaw: -Math.PI / 180,
  pitch: 50 * Math.PI / 180,
  zoom: airportZoomLimits.min,
  target: [0, 0, 14],
}

export function airportZoom(zoom) {
  return Math.min(airportZoomLimits.max, Math.max(airportZoomLimits.min, zoom))
}

export function airportViewportFraming({ width, height }) {
  const padding = Math.min(width, height) * .04
  const baseX = airportBase.points.map(([x]) => x)
  const baseZ = airportBase.points.map(([, z]) => z)
  const sites = Object.values(airportProjectSites)
  const projectHalfWidth = Math.max(...sites.flatMap(({ area }) => [Math.abs(area[0]), Math.abs(area[2])]))
  const projectHalfDepth = Math.max(...sites.map(({ anchor }) => Math.abs(anchor[2] - airportHomeView.target[2])))
  // 优先填满视口，同时让总览中最外侧的项目锚点留在屏内。
  const fill = Math.max(width / (Math.max(...baseX) - Math.min(...baseX)), height / (Math.max(...baseZ) - Math.min(...baseZ)))
  return Math.min(fill, (width / 2 - padding) / projectHalfWidth, (height / 2 - padding) / projectHalfDepth)
}

export const airportProjectSites = {
  'p-000': {
    anchor: [-263, 35, 29], area: [-356, -45, -177, 108],
    equipment: { 塔吊: [-177, 63, 53], 升降机: [-311, 18, 47] },
  },
  'p-001': {
    anchor: [236, 42, 19], area: [140, -53, 331, 105],
    equipment: { 塔吊: [318, 63, 95], 升降机: [263, 18, 70] },
  },
  'p-east-terminal': { anchor: [306, 23, -250], area: [237, -311, 372, -195] },
  'p-phase3': { anchor: [-63, 27, -250], area: [-124, -304, 4, -204] },
  'p-east-apron': { anchor: [59, 1, 111], area: [27, 63, 139, 132] },
  'p-pump-002': { anchor: [195, 14, 222], area: [162, 192, 243, 246] },
  'p-003': { anchor: [-188, 1, 278], area: [-310, 256, -65, 300] },
}

export function airportProjectSite(projectId, index) {
  return airportProjectSites[projectId] || {
    anchor: [-384 + (index % 9) * 85, 0, -325 + Math.floor(index / 9) * 35],
  }
}

export function airportEquipmentAnchor(site, type) {
  if (site.equipment?.[type]) return site.equipment[type]
  const [x, , z] = site.anchor
  const [left, back, right, front] = site.area || [x - 30, z - 30, x + 30, z + 30]
  if (type === 'camera') return [right - 12, 19, front - 11]
  if (type === 'formwork') return [left + 16, 17, back + 13]
  return site.anchor
}

export function airportDeviceAnchors(site, count) {
  const [x, , z] = site.anchor
  const [left, back, right, front] = site.area || [x - 58, z - 42, x + 58, z + 42]
  const width = right - left
  const depth = front - back
  const columns = Math.min(count, Math.ceil(Math.sqrt(count * width / depth)))
  const rows = Math.ceil(count / columns)
  // 测点没有地理坐标时，在所属项目的示意范围内分布，筛选时保持点位不动。
  return Array.from({ length: count }, (_, index) => [
    left + (index % columns + .5) * width / columns, 1,
    back + (Math.floor(index / columns) + .5) * depth / rows,
  ])
}

export function airportProjection({ yaw, pitch, zoom, target = airportHomeView.target }, framing = 1, viewport = airportViewSize) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw)
  const elevation = Math.sin(pitch), vertical = Math.cos(pitch)
  const scale = zoom * framing
  return ([x, y, z]) => {
    const localX = x - target[0]
    const localZ = z - target[2]
    const horizontal = localX * cos - localZ * sin
    const forward = localX * sin + localZ * cos
    return {
      x: viewport.width / 2 + horizontal * scale,
      y: viewport.height / 2 + (forward * elevation - (y - target[1]) * vertical) * scale,
      depth: forward * vertical + (y - target[1]) * elevation,
    }
  }
}

const ground = []
const volumes = []
export const airportModel = { ground, volumes }
const coords = (points, height) => points.map(([x, z]) => [x, height, z])
export const footprint = ([x1, z1, x2, z2]) => [[x1, z1], [x2, z1], [x2, z2], [x1, z2]]
const rectangle = (x, z, w, d) => footprint([x - w / 2, z - d / 2, x + w / 2, z + d / 2])

function surface(points, fill, stroke, height = 0) {
  ground.push({ vertices: coords(points, height), fill, stroke })
}
function road(points, fill, width, height = .14) {
  ground.push({ vertices: coords(points, height), stroke: fill, width, open: true })
}
function pad(x, z, width, depth, fill, stroke, height) {
  surface(rectangle(x, z, width, depth), fill, stroke, height)
}

const colors = {
  terminal: { top: '#cee3ee', side: '#426b8a', line: '#92bcd4', windows: true },
  roof: { top: '#bddce9', side: '#6895af', line: '#e4f6ff' },
  skylight: { top: '#73a9c3', side: '#6999ab', line: '#b8e7f0' },
  support: { top: '#7e9cac', side: '#355567', line: '#a5c9d380', windows: true },
  plant: { top: '#7cabc3', side: '#375b73', line: '#8cc0dbab' },
  concrete: { top: '#d0d9df', side: '#89a8b6', line: '#effaff' },
  accent: { top: '#ddaa51', side: '#926b3b', line: '#f6d596' },
  excavation: { top: '#243748', side: '#566e81', line: '#b2c5cb' },
}

export function airportEquipmentVolumes({ type, anchor: [x, , z], selected }) {
  const parts = []
  const part = (dx, dz, w, d, bottom, top, material) => {
    parts.push({ points: rectangle(x + dx, z + dz, w, d), bottom, top, paint: colors[material], selected })
  }
  if (type === '升降机') {
    part(0, 0, 11, 9, 0, 1, 'concrete')
    part(-2, 0, 1.5, 2, 1, 37, 'accent')
    part(2, 0, 1.5, 2, 1, 37, 'accent')
    for (let y = 5; y < 36; y += 6) part(0, 0, 6, 2, y, y + .8, 'accent')
    part(0, 2, 6, 5, 13, 18, 'terminal')
  } else if (type === 'pit') {
    part(0, 0, 42, 26, 0, .4, 'excavation')
    for (const offset of [-1, 1]) {
      part(0, offset * 13, 44, 2, 0, 2.8, 'concrete')
      part(offset * 21, 0, 2, 24, 0, 2.8, 'concrete')
      for (const xOffset of [-11, 0, 11]) part(xOffset, offset * 11, .8, 4, 0, 1.6, 'accent')
    }
    part(0, 0, 1.5, 1.5, .4, 3.5, 'accent')
  } else if (type === 'formwork') {
    for (const xOffset of [-11, 0, 11]) {
      for (const zOffset of [-7, 7]) part(xOffset, zOffset, 1.2, 1.2, 0, 17, 'accent')
    }
    for (const altitude of [5, 11, 16]) {
      for (const offset of [-1, 1]) {
        part(0, offset * 7, 24, 1.2, altitude, altitude + 1, 'accent')
        part(offset * 11, 0, 1.2, 14, altitude, altitude + 1, 'accent')
      }
    }
    part(0, 0, 8, 15, 16.5, 17.5, 'support')
  } else if (type === 'camera') {
    part(0, 0, 4, 4, 0, 1, 'concrete')
    part(0, 0, 1.2, 1.2, 1, 18, 'plant')
    part(1.6, 0, 4.6, 1.3, 17, 18.5, 'plant')
    part(2, 0, 5.2, 2.6, 18.5, 20.5, 'roof')
    part(4.2, 0, 1, 2.2, 18.6, 20.2, 'excavation')
  }
  return parts
}

function build(points, bottom, top, material, projectId) {
  volumes.push({ points, bottom, top, paint: colors[material], projectId })
}
function box(x, z, width, depth, bottom, top, material, projectId) {
  build(rectangle(x, z, width, depth), bottom, top, material, projectId)
}
function rotated(points, x, z, angle) {
  const c = Math.cos(angle), s = Math.sin(angle)
  return points.map(([u, v]) => [x + u * c - v * s, z + u * s + v * c])
}
function arm(x, z, width, length, angle, bottom, top, material, projectId) {
  build(rotated([[-width / 2, 0], [width / 2, 0], [width / 2, length], [-width / 2, length]], x, z, angle), bottom, top, material, projectId)
}

const coast = [[-459, -344], [438, -344], [466, -324], [466, 301], [425, 342], [-434, 342], [-467, 314], [-467, -314]]
export const airportBase = { points: coast, bottom: -22, top: -1, paint: { top: '#355952', side: '#183645', line: '#73b4bd' } }
surface([[-466, 301], [-425, 310], [-272, 306], [-182, 320], [80, 314], [253, 323], [420, 309], [464, 293], [425, 342], [-434, 342]], '#194c65', '#5a919f')
road([[-453, 299], [-424, 307], [-270, 303], [-183, 317], [80, 311], [252, 320], [423, 305], [455, 291]], '#77b9bb', 1.3)
road([[-446, 329], [-316, 325], [-140, 338], [72, 327], [223, 337], [427, 324]], '#41819b70', 1)
road([[-440, -325], [440, -325], [447, -311], [447, 240], [409, 304]], '#2d444c', 12)
road([[-440, -325], [440, -325], [447, -311], [447, 240], [409, 304]], '#779092', 1)
road([[-452, -276], [-368, -296], [-152, -296], [-134, -269], [-13, -269], [26, -290], [420, -290], [447, -267]], '#597277', 11)
road([[-452, -276], [-368, -296], [-152, -296], [-134, -269], [-13, -269], [26, -290], [420, -290], [447, -267]], '#9aa59e', 1)

for (const z of [-157, 163, 277]) {
  const center = z === 277 ? -32 : 3
  const half = z === 277 ? 385 : 410
  pad(center, z, half * 2 + 8, 42, '#283f49', '#82a7b5')
  pad(center, z, half * 2, 31, '#1e3545', '#bfced1')
  road([[center - half, z - 12], [center + half, z - 12]], '#adcad0', 1)
  road([[center - half, z + 12], [center + half, z + 12]], '#adcad0', 1)
  for (let x = center - half + 31; x < center + half - 24; x += 30) {
    pad(x, z, 11, 1.45, '#cad7d9')
  }
  for (const x of [center - half + 10, center + half - 10]) {
    for (let offset = -8; offset <= 8; offset += 4) pad(x, z + offset, 14, 1.9, '#eef6ee')
  }
}

const taxiways = [-195, -115, 118, 204, 244]
for (const z of taxiways) {
  road([[-411, z], [-382, z - 7], [380, z - 7], [417, z]], '#84989d', 9)
  road([[-411, z], [-382, z - 7], [380, z - 7], [417, z]], '#425963', 6.5)
  road([[-411, z], [-382, z - 7], [380, z - 7], [417, z]], '#c5b27b', .8)
}
for (const x of [-392, -160, 125, 351]) {
  road([[x, -195], [x + 15, -156], [x, -104], [x, 115], [x - 11, 163], [x, 236]], '#82969a', 9)
  road([[x, -195], [x + 15, -156], [x, -104], [x, 115], [x - 11, 163], [x, 236]], '#435c65', 6.5)
  road([[x, -195], [x + 15, -156], [x, -104], [x, 115], [x - 11, 163], [x, 236]], '#c9aa6a', .85)
}
for (const x of [-309, -68, 235]) {
  road([[x - 21, -115], [x + 1, -133], [x + 28, -156]], '#839a9f', 7.5)
  road([[x - 20, 196], [x + 1, 225], [x + 28, 272]], '#839a9f', 7.5)
}

for (const [x, z, w, d] of [
  [-265, 30, 208, 158], [-31, 19, 219, 171], [241, 21, 211, 175], [75, 101, 123, 58],
  [-68, -240, 169, 85], [105, -230, 152, 57], [304, -252, 159, 82], [207, 218, 95, 37],
]) pad(x, z, w, d, '#657984', '#92a8ac')
for (const [x, z, w, d] of [
  [-295, -260, 126, 58], [113, -292, 136, 39], [388, -218, 83, 71],
  [-360, 219, 71, 33], [-10, 215, 118, 36], [360, 53, 102, 91],
]) pad(x, z, w, d, '#446761', '#65817a')
for (const site of Object.values(airportProjectSites)) {
  surface(footprint(site.area), '#44cbd215', '#77d9d2a0', .31)
}

// 参考总平面图的西侧 H 形、中央 X 形和东侧十字形体量。
for (const z of [-18, 75]) {
  box(-262, z, 153, 20, 0, 20, 'terminal', 'p-000')
  box(-262, z, 160, 23, 20, 25, 'roof', 'p-000')
}
box(-265, 28, 70, 99, 0, 27, 'terminal', 'p-000')
for (let x = -293; x <= -235; x += 9) {
  box(x, 28, 8, 89, 27, 32 + Math.max(0, 4 - Math.abs(x + 264) / 7), 'roof', 'p-000')
}
const xTerminal = [-37, 17]
for (const angle of [0.92, -0.92, Math.PI - 0.92, Math.PI + 0.92]) {
  arm(...xTerminal, 25, 92, angle, 0, 22, 'terminal')
  arm(...xTerminal, 30, 95, angle, 22, 29, 'roof')
  arm(...xTerminal, 4, 89, angle, 29, 30, 'skylight')
}
build(rotated([[-21, -16], [0, -26], [21, -16], [21, 16], [0, 26], [-21, 16]], ...xTerminal, 0), 0, 34, 'roof')

box(232, 19, 165, 24, 0, 25, 'terminal', 'p-001')
box(232, 19, 170, 29, 25, 31, 'roof', 'p-001')
box(232, 19, 28, 119, 0, 27, 'terminal', 'p-001')
box(232, 19, 33, 125, 27, 34, 'roof', 'p-001')
build([[262, -9], [291, -36], [315, -48], [328, -27], [330, 65], [314, 82], [290, 66], [262, 47]], 0, 32, 'terminal', 'p-001')
build([[256, -10], [290, -42], [318, -55], [337, -27], [339, 72], [317, 90], [286, 69], [256, 49]], 32, 42, 'roof', 'p-001')
for (let x = 160; x < 267; x += 20) box(x, 19, 10, 5, 31, 32, 'skylight', 'p-001')

box(-91, -256, 68, 35, 0, 24, 'terminal', 'p-phase3')
box(-91, -256, 72, 39, 24, 28, 'roof', 'p-phase3')
box(-91, -216, 15, 52, 0, 13, 'roof', 'p-phase3')
box(-39, -259, 33, 29, 0, 20, 'roof', 'p-phase3')
for (const angle of [0.59, -0.59]) arm(-38, -256, 13, 51, angle, 0, 16, 'terminal', 'p-phase3')

for (const [x, z, w, d, h, projectId] of [
  [270, -258, 45, 27, 16, 'p-east-terminal'], [326, -253, 54, 31, 23, 'p-east-terminal'],
  [327, -290, 54, 20, 17, 'p-east-terminal'], [285, -219, 61, 21, 15, 'p-east-terminal'],
  [110, -245, 87, 20, 18], [110, -220, 87, 18, 13], [176, -226, 29, 38, 16],
  [-316, -267, 49, 24, 16], [-257, -268, 41, 26, 12], [-292, -227, 87, 18, 9],
  [-369, 45, 27, 63, 12], [382, 16, 36, 24, 18], [385, 53, 31, 23, 16],
  [197, 222, 38, 21, 14, 'p-pump-002'], [229, 218, 16, 15, 9, 'p-pump-002'],
]) box(x, z, w, d, 0, h, 'support', projectId)

for (const x of [174, 218]) {
  box(x, 240, 16, 9, 0, 7, 'plant', 'p-pump-002')
}

// 廊桥、机位和飞机在模型里使用同一套地面坐标。
const aircraftOutline = [[0, -13], [1.6, -9], [2.3, -2], [12, 4], [12, 6], [2.4, 4.3], [1.7, 9], [5, 12], [5, 13], [0, 12], [-5, 13], [-5, 12], [-1.7, 9], [-2.4, 4.3], [-12, 6], [-12, 4], [-2.3, -2], [-1.6, -9]]
function aircraft(x, z, angle) {
  const stand = rotated([[-14, -13], [14, -13], [14, 15], [-14, 15]], x, z, angle)
  surface(stand, null, '#b1c6c69a', .35)
  build(rotated(aircraftOutline, x, z, angle), 1.1, 2.4, 'concrete')
  const tail = rotated([[-.7, 7], [.7, 7], [.7, 12], [-.7, 12]], x, z, angle)
  build(tail, 2.2, 5.2, 'skylight')
}
for (const x of [-323, -295, -235, -205]) {
  for (const [z, angle] of [[-44, Math.PI], [101, 0]]) {
    aircraft(x, z, angle)
    box(x + 3, z + (angle ? 13 : -13), 4, 16, 3, 5, 'roof')
  }
}
for (const [x, z, yaw] of [
  [-117, -2, -1.4], [-93, 54, -1.1], [22, -31, 1.3], [34, 45, 1.4],
  [158, -19, -2.7], [184, 48, -.6], [267, 58, .4], [149, 99, -1.5],
  [29, 101, 0], [62, 101, 0], [96, 101, 0], [-122, -213, Math.PI], [8, -215, 0],
]) aircraft(x, z, yaw)

// 地面排水带、工区机械与塔台提供高度参照。
for (let x = -381; x <= 385; x += 33) {
  road([[x, 312], [x + 18, 312]], '#6eb4cc4f', 1, -.05)
}
for (const [x, z, projectId] of [[-177, 53, 'p-000'], [318, 95, 'p-001']]) {
  box(x, z, 9, 9, 0, 4, 'concrete', projectId)
  box(x, z, 4, 4, 4, 60, 'accent', projectId)
  box(x + 10, z, 55, 3, 60, 63, 'accent', projectId)
  box(x + 36, z, 1.4, 1.4, 42, 60, 'accent', projectId)
}
box(126, -233, 10, 11, 0, 39, 'support')
box(126, -233, 19, 18, 34, 43, 'skylight')
