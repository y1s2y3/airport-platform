import JSZip from 'jszip'
import { read, utils, write } from 'xlsx'
import { bindingDeviceTypes, pitDeviceType } from '../mock/majorHazard'
import { pitIndicators } from '../mock/deepFoundationPit'

const sharedColumns = [
  ['regionName', '所属区域'],
  ['contact', '联系人'],
  ['contactPhone', '联系电话'],
  ['remark', '备注'],
]
const pointColumns = [['pointName', '监测点位'], ['monitoringItem', '监测项']]

function templateColumns(deviceType) {
  if (!bindingDeviceTypes.includes(deviceType)) throw new Error('请先选择设备类型')
  const columns = [['name', '设备名称']]
  if (deviceType !== pitDeviceType) columns.push(['deviceNo', '设备SN'])
  columns.push(...sharedColumns)
  if (deviceType === pitDeviceType) columns.splice(2, 0, ...pointColumns)
  return columns
}

export function buildMonitorDeviceTemplate(deviceType) {
  const columns = templateColumns(deviceType)
  // 将待填单元格设为文本，保留设备 SN、联系电话和点号的前导零。
  const rows = Array.from({ length: 100 }, () => Array(columns.length).fill(''))
  const sheet = utils.aoa_to_sheet([columns.map(([, label]) => label), ...rows])
  sheet['!cols'] = columns.map(([key]) => ({ wch: key === 'remark' ? 28 : 21 }))
  for (const [address, cell] of Object.entries(sheet)) {
    if (!address.startsWith('!') && utils.decode_cell(address).r > 0) cell.z = '@'
  }
  const workbook = utils.book_new()
  utils.book_append_sheet(workbook, sheet, deviceType)
  return workbook
}

function escapeXml(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

export async function downloadMonitorDeviceTemplate(deviceType) {
  const filename = deviceType + '导入模板.xlsx'
  const columns = templateColumns(deviceType)
  const required = deviceType === pitDeviceType
    ? new Set(['name', 'pointName', 'monitoringItem'])
    : new Set(['name', 'deviceNo'])
  const workbook = buildMonitorDeviceTemplate(deviceType)
  const zip = await JSZip.loadAsync(write(workbook, { type: 'array', bookType: 'xlsx' }))
  const sheetPath = 'xl/worksheets/sheet1.xml'
  let source = await zip.file(sheetPath).async('string')

  // 用单元格富文本标红星号，保留表头文字的原有颜色。
  for (const [index, [key, label]] of columns.entries()) {
    if (!required.has(key)) continue
    const address = utils.encode_cell({ r: 0, c: index })
    const text = escapeXml(label)
    const plain = '<c r="' + address + '" t="str"><v>' + text + '</v></c>'
    if (!source.includes(plain)) throw new Error('未能生成模板表头，请重新下载')
    const rich = '<c r="' + address + '" t="inlineStr"><is><r><t>' + text +
      '</t></r><r><rPr><color rgb="FFFF0000"/></rPr><t>*</t></r></is></c>'
    source = source.replace(plain, rich)
  }

  if (deviceType === pitDeviceType) {
    // SheetJS 不写入数据验证。在生成的深基坑工作表中加入 Excel 下拉规则。
    const column = utils.encode_col(columns.findIndex(([key]) => key === 'monitoringItem'))
    const options = escapeXml('"' + pitIndicators.map((item) => item.label).join(',') + '"')
    const validation = '<dataValidations count="1"><dataValidation type="list" allowBlank="1" ' +
      'showDropDown="0" showErrorMessage="1" errorStyle="stop" errorTitle="监测项无效" ' +
      'error="请从下拉列表中选择监测项。" sqref="' + column + '2:' + column +
      '1048576"><formula1>' + options + '</formula1></dataValidation></dataValidations>'
    source = source.replace('</sheetData>', '</sheetData>' + validation)
  }

  zip.file(sheetPath, source)
  const blob = await zip.generateAsync({
    type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function normalizeHeader(value) {
  return String(value ?? '').replace(/\s+/g, '').replace(/[＊*]$/, '')
}

export function parseMonitorDeviceFile(buffer, deviceType) {
  const columns = templateColumns(deviceType)
  let workbook
  try {
    workbook = read(buffer, { type: 'array' })
  } catch {
    throw new Error('无法读取 Excel 文件，请检查文件格式后重试')
  }
  if (workbook.SheetNames.length !== 1 || workbook.SheetNames[0] !== deviceType) {
    throw new Error('工作表与所选设备类型不一致，请使用“' + deviceType + '”导入模板')
  }
  const matrix = utils.sheet_to_json(workbook.Sheets[deviceType], {
    header: 1, raw: false, defval: '', blankrows: true, range: 0,
  })
  const headers = (matrix[0] || []).map(normalizeHeader)
  const positions = columns.map(([, label]) => headers.indexOf(normalizeHeader(label)))
  if (positions.includes(-1) || headers.filter(Boolean).length !== columns.length) {
    throw new Error('工作表表头与模板不一致，请保留模板字段')
  }

  const knownColumns = new Set(positions)
  const rows = []
  for (const [index, values] of matrix.entries()) {
    if (!index || !values.some((value) => String(value).trim())) continue
    const rowNo = index + 1
    if (values.some((value, column) => !knownColumns.has(column) && String(value).trim())) {
      throw new Error(deviceType + '第 ' + rowNo + ' 行：请将数据填入模板对应的列')
    }
    const row = Object.fromEntries(columns.map(([key], column) => [
      key, String(values[positions[column]] ?? '').trim(),
    ]))
    if (deviceType === pitDeviceType) {
      const indicator = pitIndicators.find((item) => item.label === row.monitoringItem)
      if (!row.pointName || !indicator) {
        throw new Error(deviceType + '第 ' + rowNo + ' 行：请填写监测点位及有效的监测项')
      }
      if (row.pointName.length > 60 || row.regionName.length > 60) {
        throw new Error(deviceType + '第 ' + rowNo + ' 行：所属区域和监测点位最多填写 60 个字符')
      }
      row.code = indicator.code
    }
    rows.push({ ...row, rowNo })
  }
  if (!rows.length) throw new Error('表格中没有可导入的设备')
  return rows
}
