import { dashboardDemoProjects } from './projectDashboardDemoProjects.js'

// 顺序为塔吊、升降机、桩基机械、复合地基机械、环境监测设备。
const devicePlans = {
  'p-000': [2, 1, 1, 0, 2],
  'p-001': [1, 2, 0, 1, 1],
  'p-003': [1, 0, 2, 1, 2],
  'p-east-terminal': [3, 2, 1, 1, 2],
  'p-phase3': [2, 1, 2, 2, 1],
  'p-east-apron': [0, 0, 3, 2, 2],
  'p-pump-002': [0, 1, 2, 0, 1],
  'p-017': [2, 2, 1, 0, 1],
  'p-019': [1, 0, 1, 1, 2],
  'p-027': [1, 1, 0, 0, 1],
}

const deviceTemplates = [
  ['塔吊', 'TD', '塔吊QTZ125', '主体施工区', '起重力矩', 96, 90, '%'],
  ['升降机', 'SJ', '升降机SC200', '主体施工区', '载重量', 2110, 2000, 'kg'],
  ['桩基机械', 'ZJ', '旋挖钻机', '桩基施工区', '钻孔深度', 31.8, 30, 'm'],
  ['复合地基机械', 'FH', '复合地基桩机', '地基处理区', '施工电流', 93, 85, 'A'],
  ['环境监测设备', 'HJ', '扬尘噪声监测仪', '施工边界', '噪声', 73, 70, 'dB'],
]
const alertLevels = ['一般预警', '较大预警', '重大预警']

export function getMachineDashboardProjects(projects, today) {
  const registered = new Map(projects.map(project => [project.id, project]))
  const demoProjects = new Map(dashboardDemoProjects.map(project => [project.id, project]))
  return Object.entries(devicePlans).flatMap(([id, counts], projectIndex) => {
    const project = registered.get(id) || demoProjects.get(id)
    if (!project) return []
    const levels = project.majorDevices?.length ? alertLevels.slice(0, 2) : alertLevels

    const devices = counts.flatMap((count, typeIndex) => {
      const [type, prefix, name, area] = deviceTemplates[typeIndex]
      return Array.from({ length: count }, (_, index) => {
        const number = prefix + '-' + String(projectIndex + 1).padStart(2, '0') + '-' + String(index + 1).padStart(2, '0')
        return {
          id: 'screen-' + number, type, name: name + '（' + number + '）', number,
          location: area + (index ? ' ' + (index + 1) + ' 区' : ''),
          status: (projectIndex + typeIndex * 3 + index) % 7 === 0 ? '离线' : '在线',
        }
      })
    })
    const alerts = devices.filter((_, index) => (projectIndex + index) % 3 === 0).map((device, index) => {
      const [type, , , , metric, current, threshold, unit] = deviceTemplates.find(template => template[0] === device.type)
      const daysAgo = (projectIndex + index) % 4
      const date = new Date(Date.parse(today + 'T00:00:00Z') - daysAgo * 86_400_000).toISOString().slice(0, 10)
      return {
        id: device.id + '-alert', type, device: device.name, location: device.location,
        time: date + ' ' + String(8 + (projectIndex + index * 2) % 10).padStart(2, '0') + ':15:00',
        alertType: metric + '超限', metric, current, threshold, unit,
        summary: device.name + '的' + metric + '超过监测阈值',
        severity: levels[(projectIndex + index) % levels.length],
        status: index % 2 ? '已处置' : '未处置',
      }
    })

    return [{
      ...project,
      machineDevices: [...(project.machineDevices ?? []), ...devices],
      machineAlerts: [...(project.machineAlerts ?? []), ...alerts],
    }]
  })
}
