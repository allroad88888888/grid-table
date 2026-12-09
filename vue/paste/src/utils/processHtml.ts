import { parseDelimitedMatrix } from '../table/formatOutput'

/**
 * 处理 HTML 内容，将其中的图片 src 替换为 base64 数据
 */
export function processHtmlWithImages(htmlContent: string, images: string[]): string {
  if (!htmlContent || images.length === 0) {
    return htmlContent
  }

  const parser = new DOMParser()
  const doc = parser.parseFromString(htmlContent, 'text/html')
  const imgElements = doc.querySelectorAll('img')

  imgElements.forEach((img, index) => {
    if (index < images.length) {
      img.src = images[index]
    }
  })

  return doc.body.innerHTML
}

/**
 * 解析 HTML 中的表格数据（保留单元格原始文本）
 */
export function parseTableData(html: string): string[][] | null {
  if (!html) return null
  const parser = new DOMParser()
  const doc = parser.parseFromString(html, 'text/html')
  const table = doc.querySelector('table')
  if (!table) return null

  const result: string[][] = []
  const rows = table.querySelectorAll('tr')

  rows.forEach((row) => {
    const rowData: string[] = []
    const cells = row.querySelectorAll('td, th')
    cells.forEach((cell) => {
      rowData.push(cell.textContent ?? '')
    })
    if (rowData.length > 0) {
      result.push(rowData)
    }
  })

  return result
}

/**
 * 解析 CSV/TSV 字符串为二维数组
 */
export function parseCsv(content: string): string[][] {
  const delimiter = content.includes('\t') ? '\t' : ','
  return parseDelimitedMatrix(content, delimiter).map((row) => row.map((cell) => cell.trim()))
}
