function fileToBase64(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (event) => {
      resolve(typeof event.target?.result === 'string' ? event.target.result : '')
    }
    reader.onerror = () => {
      reject(reader.error ?? new Error('Failed to read image file'))
    }
    reader.readAsDataURL(file)
  })
}

export function extractImagesFromFiles(files: FileList): Promise<string>[] {
  const promises: Promise<string>[] = []

  Array.from(files).forEach((file) => {
    if (file.type.startsWith('image/')) {
      promises.push(fileToBase64(file))
    }
  })

  return promises
}

export function extractImagesFromItems(items: DataTransferItemList): Promise<string>[] {
  const promises: Promise<string>[] = []

  Array.from(items).forEach((item) => {
    if (item.type.startsWith('image/')) {
      const blob = item.getAsFile()
      if (blob) {
        promises.push(fileToBase64(blob))
      }
    }
  })

  return promises
}

export function collectImages(clipboardData: DataTransfer): Promise<string>[] {
  const imagePromises: Promise<string>[] = []

  if (clipboardData.files && clipboardData.files.length > 0) {
    imagePromises.push(...extractImagesFromFiles(clipboardData.files))
  }

  if (clipboardData.items) {
    imagePromises.push(...extractImagesFromItems(clipboardData.items))
  }

  return imagePromises
}

export async function resolveImages(imagePromises: Promise<string>[]): Promise<string[]> {
  if (imagePromises.length === 0) return []
  const images = await Promise.all(imagePromises)
  return [...new Set(images.filter(Boolean))]
}
