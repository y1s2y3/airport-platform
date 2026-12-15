import { reactive, watch } from 'vue'
import { DEFAULT_INSPECTOR_LABEL, HAZARD_LEVELS, INSPECTION_CATEGORIES, resolveInspectionProjectId } from '../config/inspectionManagement'
import { getDemoInspectionPeople, inspectionPeoplePool } from '../mock/inspectionPeople'
import { COC_PROJECT_OPTIONS } from '../config/projectOptions'
import { listSysUsers } from '../mock/sysUsers'

export const inspectorCandidates = [
  ...inspectionPeoplePool,
  { id: 'quality-inspector', name: '郑工', role: '质量巡检人（监理）', phone: '138****8101' },
  { id: 'quality-rectifier', name: '林工', role: '施工单位质量整改人', phone: '138****8102' },
  { id: 'quality-contractor-manager', name: '许经理', role: '施工单位项目经理', phone: '138****8103' },
  { id: 'quality-reviewer', name: '蒋工', role: '监理单位质量复核人', phone: '138****8104' },
  { id: 'quality-director', name: '冯总监', role: '监理单位项目总监', phone: '138****8105' },
  { id: 'project-department-head', name: '何部长', role: '项目部长', phone: '138****8107' },
  { id: 'quality-hq-manager', name: '邓经理', role: '指挥部项目经理', phone: '138****8106' },
  ...COC_PROJECT_OPTIONS.map(project => ({ id: `manager-${project.id}`, name: getDemoInspectionPeople(project.id).manager, role: '指挥部项目经理', phone: '138****8000' })),
]
export const INSPECTION_PERSON_CONFIG_GROUPS = [
  { value: '安全', label: '安全、其他' },
  { value: '质量', label: '质量' },
]
export const INSPECTION_COMPLETION_CC_GROUPS = {
  安全: [
    { key: 'majorCompletionCcIds', label: 'Ⅰ重大隐患', levels: [HAZARD_LEVELS[0], '重大', '重大隐患'] },
    { key: 'focusedCompletionCcIds', label: 'Ⅱ较大／重点关注', levels: [HAZARD_LEVELS[1], '较大', '较大隐患', '重大关注', '重点关注'] },
  ],
  质量: [
    { key: 'majorCompletionCcIds', label: 'A 级', levels: ['A'] },
    { key: 'focusedCompletionCcIds', label: 'B／C 级', levels: ['B', 'C'] },
  ],
}

export const INSPECTION_COPY_FIELDS = [
  { key: 'issueCcPersons', configKey: 'issueCcIds', label: '下发整改单抄送人' },
  { key: 'completionCcPersons', configKey: 'completionCcIds', label: '整改单完成抄送人' },
]
export function getInspectionCopyDetailFields(record, fallback) {
  return INSPECTION_COPY_FIELDS.map(({ key, label }) => {
    const recipients = record?.[key] ?? (key === 'issueCcPersons' ? record?.ccPersons : undefined)
      ?? fallback?.[key] ?? (key === 'issueCcPersons' ? fallback?.ccPersons : undefined)
    const value = (Array.isArray(recipients) ? recipients : String(recipients ?? '').split('、'))
      .map(person => String(person ?? '').trim()).filter(Boolean).join('、')
    return { key, label, value: value || '未设置' }
  })
}

const KEY = 'airport-inspection-person-config-shared-v3'
const LEGACY_KEY = 'airport-inspection-person-config-by-category-v2'
const personnelCategory = category => category === '其他' ? '安全' : category
export function inspectionPersonIds(value) {
  return [...new Set((Array.isArray(value) ? value : [value]).filter(Boolean))]
}
function normalizePeople(config) {
  const completionCcIds = inspectionPersonIds(config.completionCcIds)
  const [majorRecipient, focusedRecipient] = config.inspectionCategory === '质量'
    ? ['quality-hq-manager', 'quality-reviewer']
    : [`manager-${config.projectId}`, getDemoInspectionPeople(config.projectId).reviewer.id]
  return {
    ...config,
    rectifierId: inspectionPersonIds(config.rectifierId),
    reviewerId: inspectionPersonIds(config.reviewerId),
    inspectorId: inspectionPersonIds(config.inspectorId),
    managerId: inspectionPersonIds(config.managerId),
    contractorManagerId: inspectionPersonIds(config.contractorManagerId || 'quality-contractor-manager'),
    directorId: inspectionPersonIds(config.directorId || 'quality-director'),
    departmentHeadId: inspectionPersonIds(config.departmentHeadId || 'project-department-head'),
    issueCcIds: inspectionPersonIds(config.issueCcIds ?? config.managerId),
    completionCcIds,
    majorCompletionCcIds: inspectionPersonIds(config.majorCompletionCcIds ?? (completionCcIds.length ? completionCcIds : [majorRecipient])),
    focusedCompletionCcIds: inspectionPersonIds(config.focusedCompletionCcIds ?? (completionCcIds.length ? completionCcIds : [focusedRecipient])),
  }
}
const defaults = COC_PROJECT_OPTIONS.flatMap(project => INSPECTION_PERSON_CONFIG_GROUPS.map(({ value: inspectionCategory }) => {
  const people = getDemoInspectionPeople(project.id)
  const quality = inspectionCategory === '质量'
  return {
    projectId: project.id, inspectionCategory, manager: people.manager,
    inspectorId: quality ? 'quality-inspector' : (project.id === 'p-004' ? '' : people.inspector.id),
    rectifierId: quality ? 'quality-rectifier' : people.rectifier.id,
    reviewerId: quality ? 'quality-reviewer' : people.reviewer.id,
    managerId: quality ? 'quality-hq-manager' : `manager-${project.id}`,
    contractorManagerId: 'quality-contractor-manager',
    directorId: 'quality-director',
    departmentHeadId: 'project-department-head',
  }
}))
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || localStorage.getItem(LEGACY_KEY) || 'null')
  if (Array.isArray(saved)) for (const config of defaults) {
    // 合并时优先沿用安全配置；仅有其他配置的项目使用其他配置，旧缓存保留以便核对。
    const match = saved.find(item => item.projectId === config.projectId && item.inspectionCategory === config.inspectionCategory)
      || (config.inspectionCategory === '安全' ? saved.find(item => item.projectId === config.projectId && item.inspectionCategory === '其他') : null)
    if (match) Object.assign(config, match, { projectId: config.projectId, inspectionCategory: personnelCategory(match.inspectionCategory) })
  }
} catch { /* 保留初始配置。 */ }
export const inspectionPersonConfigs = reactive(defaults.map(normalizePeople))
watch(inspectionPersonConfigs, value => {
  try { localStorage.setItem(KEY, JSON.stringify(value)) } catch { /* 会话内可继续使用。 */ }
}, { deep: true, immediate: true })
export function getInspectionPersonConfig(projectIdOrName, category = '安全') {
  const projectId = resolveInspectionProjectId(projectIdOrName)
  return inspectionPersonConfigs.find(item => item.projectId === projectId && item.inspectionCategory === personnelCategory(category))
}
export function listInspectionPersonCandidates() {
  const users = listSysUsers().filter(user => user.status === true && user.loginAccount)
  return [...inspectorCandidates, ...users.map(user => ({
    id: user.id,
    name: user.name,
    role: users.some(other => other.id !== user.id && other.name === user.name)
      ? `系统用户 · ${user.loginAccount}`
      : '系统用户',
  }))]
}

export function getInspectorById(id) {
  if (!id) return undefined
  return inspectorCandidates.find(person => person.id === id)
    || listInspectionPersonCandidates().find(person => person.id === id)
}
export function getConfiguredPersonLabel(project, category, field) {
  return formatInspectionPersonIds(getInspectionPersonConfig(project, category)?.[field])
}

function formatInspectionPersonIds(ids) {
  return inspectionPersonIds(ids).map(getInspectorById).filter(Boolean)
    .map(person => `${person.name}（${person.role}）`).join('、')
}

export function getInspectionCompletionCcDefault(project, category, hazardLevel) {
  if (!hazardLevel) return ''
  const config = getInspectionPersonConfig(project, category)
  const group = INSPECTION_COMPLETION_CC_GROUPS[personnelCategory(category)]?.find(({ levels }) => levels.includes(hazardLevel))
  const ids = group ? config?.[group.key] : undefined
  return formatInspectionPersonIds(ids ?? config?.completionCcIds)
}

export function getInspectionCopyDefaults(project, category = '安全', hazardLevel) {
  return {
    issueCcPersons: getConfiguredPersonLabel(project, category, 'issueCcIds'),
    completionCcPersons: hazardLevel === undefined
      ? getConfiguredPersonLabel(project, category, 'completionCcIds')
      : getInspectionCompletionCcDefault(project, category, hazardLevel),
  }
}
export function getProjectInspectorLabel(project, category = '安全') {
  return getConfiguredPersonLabel(project, category, 'inspectorId') || DEFAULT_INSPECTOR_LABEL
}
export function getProjectRectifierLabel(project, category = '安全') {
  return getConfiguredPersonLabel(project, category, 'rectifierId')
}
export function getProjectReviewerLabel(project, category = '安全') {
  return getConfiguredPersonLabel(project, category, 'reviewerId')
}
export function getProjectApproverLabel(project, category = '安全') {
  return getConfiguredPersonLabel(project, category, 'managerId')
}
export function hasCompleteInspectionPersonConfig(project, category = '安全') {
  const config = getInspectionPersonConfig(project, category)
  return Boolean(inspectionPersonIds(config?.inspectorId).length && inspectionPersonIds(config?.rectifierId).length && inspectionPersonIds(config?.reviewerId).length
    && inspectionPersonIds(config?.managerId).length && inspectionPersonIds(config?.departmentHeadId).length
    && (category !== '质量' || (inspectionPersonIds(config?.contractorManagerId).length && inspectionPersonIds(config?.directorId).length)))
}
export function hasInspectionInspectorConfig(project, category = '安全') {
  return Boolean(inspectionPersonIds(getInspectionPersonConfig(project, category)?.inspectorId).length)
}
export function saveInspectionPersonConfig(projectId, data, category = '安全') {
  if (!INSPECTION_CATEGORIES.includes(category)) throw new Error('请选择有效巡检分类')
  projectId = resolveInspectionProjectId(projectId)
  const existing = getInspectionPersonConfig(projectId, category)
  const value = normalizePeople({ ...existing, ...data, projectId, inspectionCategory: personnelCategory(category) })
  if (existing) { Object.assign(existing, value); return existing }
  const created = value
  inspectionPersonConfigs.push(created)
  return created
}

export function saveInspectionCopyConfig(projectId, category, recipients) {
  const config = getInspectionPersonConfig(projectId, category)
  if (!config) return false
  const groups = INSPECTION_COMPLETION_CC_GROUPS[personnelCategory(category)] ?? []
  const fields = ['issueCcIds', ...groups.map(group => group.key)]
  for (const key of fields) {
    if (recipients[key] !== undefined) config[key] = inspectionPersonIds(recipients[key]).filter(id => getInspectorById(id))
  }
  return true
}
