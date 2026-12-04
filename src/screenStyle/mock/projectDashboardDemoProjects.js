import { COC_PROJECT_OPTIONS } from '../../config/projectCatalog.js'

// 仅用于大屏演示，名称与编码采用机场项目名录。
export const dashboardDemoProjects = COC_PROJECT_OPTIONS.slice(16, 29).map(project => ({
  id: project.id,
  name: project.label,
  fullName: project.fullName,
}))
