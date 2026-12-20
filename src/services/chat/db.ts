/** 附件原件只保存在本页内存中，刷新页面即全部消失。 */
export type StoredFile = {
  id: string
  blob: Blob
}

const files = new Map<string, Blob>()

export const saveFiles = async (items: StoredFile[]): Promise<void> => {
  for (const item of items) {
    files.set(item.id, item.blob)
  }
}

export const loadFile = async (id: string): Promise<Blob | undefined> => files.get(id)

export const deleteFile = (id: string) => {
  files.delete(id)
}

export const reportStorageError = (action: string) => (error: unknown) => {
  void action
  void error
}
