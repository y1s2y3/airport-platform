export const dispatchApprovalPassed = log => ['审批通过', '验收通过'].includes(log?.action)

export function getDispatchHazardDetailLogs(record) {
  const logs = record?.statusLogs || []
  const submitted = logs.findIndex(log => log.action === '提交整改')
  const currentRound = submitted < 0 ? logs : logs.slice(0, submitted + 1)
  const findLog = (...actions) => currentRound.find(log => actions.includes(log.action)) || null
  return {
    rectification: findLog('提交整改'),
    review: findLog('复查通过', '复查不通过'),
    approval: findLog('审批通过', '审批不通过', '验收通过', '验收驳回'),
    confirmation: findLog('确认通过', '确认不通过', '项目部长确认通过'),
  }
}
