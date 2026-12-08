import { airportBase, airportEquipmentVolumes, airportModel, airportProjectSites, airportProjection, airportViewSize, footprint } from './airportBimModel.js'

function path(points, closed = true) {
  const outline = new Path2D()
  outline.moveTo(points[0].x, points[0].y)
  for (const point of points.slice(1)) outline.lineTo(point.x, point.y)
  if (closed) outline.closePath()
  return outline
}

function draw(ctx, points, { fill, stroke, width = 1, open = false }) {
  const outline = path(points, !open)
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill(outline)
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = width
    ctx.stroke(outline)
  }
  return outline
}

function modelFaces({ points, bottom, top, paint, projectId, selected }, yaw, project) {
  const makeFace = (world, fill, windows) => {
    const polygon = world.map(project)
    const depth = polygon.reduce((sum, point) => sum + point.depth, 0) / polygon.length
    return { polygon, fill, line: paint.line, depth, projectId, selected, windows }
  }
  const faces = [makeFace(points.map(([x, z]) => [x, top, z]), paint.top)]
  for (let i = 0; i < points.length; i++) {
    const [x, z] = points[i]
    const [endX, endZ] = points[(i + 1) % points.length]
    const dx = endX - x, dz = endZ - z
    if (dz * Math.sin(yaw) - dx * Math.cos(yaw) <= 0) continue
    faces.push(makeFace([[x, bottom, z], [endX, bottom, endZ], [endX, top, endZ], [x, top, z]],
      paint.side, paint.windows ? Math.floor(Math.hypot(dx, dz) / 10) : 0))
  }
  return faces
}

function drawFace(ctx, face, selected, hovered) {
  const highlight = face.selected || (face.projectId && face.projectId === (selected || hovered))
  const segment = draw(ctx, face.polygon, {
    fill: face.fill, stroke: highlight ? '#a6fbff' : face.line, width: highlight ? 1.7 : .72,
  })
  if (highlight) {
    ctx.fillStyle = '#39dff533'
    ctx.fill(segment)
  }
  if (face.windows >= 2) {
    const [a, b, c, d] = face.polygon
    const interpolate = (start, end, t) => ({
      x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t,
    })
    for (let index = 1; index < face.windows; index++) {
      const t = index / face.windows
      const lower = interpolate(a, b, t)
      const upper = interpolate(d, c, t)
      draw(ctx, [interpolate(lower, upper, .24), interpolate(lower, upper, .88)], {
        stroke: '#b7ecff81', width: .7, open: true,
      })
    }
    draw(ctx, [interpolate(a, d, .55), interpolate(b, c, .55)], { stroke: '#aee2f568', width: .8, open: true })
  }
  return segment
}

export function drawAirportModel(ctx, view, { hovered, selected, pickable, equipment, framing, viewport = airportViewSize }) {
  const { width, height } = viewport
  const project = airportProjection(view, framing, viewport)
  const background = ctx.createRadialGradient(width / 2, height * .45, 80, width / 2, height * .48, Math.max(width, height) * .45)
  background.addColorStop(0, '#244660')
  background.addColorStop(.58, '#142b41')
  background.addColorStop(1, '#061421')
  ctx.fillStyle = background
  ctx.fillRect(0, 0, width, height)

  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  for (let x = -700; x <= 700; x += 40) {
    draw(ctx, [[x, -26, -560], [x, -26, 560]].map(project), { stroke: '#648ba12d', open: true })
  }
  for (let z = -560; z <= 560; z += 40) {
    draw(ctx, [[-700, -26, z], [700, -26, z]].map(project), { stroke: '#648ba12d', open: true })
  }
  ctx.save()
  ctx.shadowBlur = 40
  ctx.shadowColor = '#000b14db'
  draw(ctx, airportBase.points.map(([x, z]) => project([x, -24, z])), { fill: '#05111d' })
  ctx.restore()
  for (const face of modelFaces(airportBase, view.yaw, project).sort((a, b) => a.depth - b.depth)) {
    drawFace(ctx, face)
  }

  for (const element of airportModel.ground) draw(ctx, element.vertices.map(project), element)
  const hits = []
  for (const [id, site] of Object.entries(airportProjectSites)) {
    const area = footprint(site.area).map(([x, z]) => project([x, .55, z]))
    if (id === selected || id === hovered) {
      draw(ctx, area, { fill: '#56dff24d', stroke: '#a1f7ff', width: 1.8 })
    }
    if (pickable) hits.push({ id, outline: path(area) })
  }
  const volumes = [...airportModel.volumes, ...equipment.flatMap(airportEquipmentVolumes)]
  const faces = volumes.flatMap(volume => modelFaces(volume, view.yaw, project))
  faces.sort((a, b) => a.depth - b.depth)
  for (const face of faces) {
    const outline = drawFace(ctx, face, selected, hovered)
    if (pickable && face.projectId) hits.push({ id: face.projectId, outline })
  }
  return hits.reverse()
}
