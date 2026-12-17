import { Prisma } from '@prisma/client'

export type FieldMeta = {
  name: string
  type: string
  isEnum: boolean
  required: boolean // wajib diisi saat tambah data (tidak punya nilai default)
  nullable: boolean
  hasDefault: boolean
  options?: string[]
  multiline?: boolean
  defaultValue?: string | number | boolean
}

export class InputError extends Error {}

const SKIP_NAMES = new Set(['createdAt', 'updatedAt'])
const SUPPORTED = new Set(['String', 'Int', 'Float', 'Decimal', 'Boolean'])

// Membaca struktur model langsung dari schema.prisma, jadi form admin
// otomatis menyesuaikan dengan kolom yang benar-benar ada di tabel.
export function getModelMeta(modelName: string) {
  const model = Prisma.dmmf.datamodel.models.find((m) => m.name === modelName)
  if (!model) throw new Error(`Model ${modelName} tidak ditemukan`)
  const enums = Prisma.dmmf.datamodel.enums
  const idField = model.fields.find((f) => f.isId)
  const idName = idField?.name ?? 'id'
  const idType = idField?.type ?? 'Int'

  const fields: FieldMeta[] = []
  for (const f of model.fields) {
    if (f.kind === 'object' || f.isList || f.isId || f.isUpdatedAt) continue
    if (SKIP_NAMES.has(f.name)) continue
    const isEnum = f.kind === 'enum'
    if (!isEnum && !SUPPORTED.has(f.type)) continue

    const d = f.default
    const defaultValue =
      typeof d === 'string' || typeof d === 'number' || typeof d === 'boolean' ? d : undefined

    fields.push({
      name: f.name,
      type: f.type,
      isEnum,
      required: f.isRequired && !f.hasDefaultValue,
      nullable: !f.isRequired,
      hasDefault: f.hasDefaultValue,
      options: isEnum
        ? enums.find((e) => e.name === f.type)?.values.map((v) => v.name)
        : undefined,
      multiline: f.type === 'String' && /desc|deskripsi|detail|catatan|note/i.test(f.name),
      defaultValue,
    })
  }
  return { fields, idName, idType }
}

export function parseId(idType: string, raw: string): number | string {
  if (idType === 'Int') {
    const n = Number(raw)
    if (!Number.isInteger(n)) throw new InputError('ID tidak valid')
    return n
  }
  return raw
}

// Mengubah isi form (semua berupa teks) menjadi tipe data yang benar,
// sekaligus hanya mengizinkan kolom yang memang ada di model.
export function coerceInput(
  fields: FieldMeta[],
  body: Record<string, unknown>,
  mode: 'create' | 'update'
) {
  const data: Record<string, unknown> = {}

  for (const f of fields) {
    const present = Object.prototype.hasOwnProperty.call(body, f.name)
    if (!present) {
      if (mode === 'create' && f.required) throw new InputError(`Kolom "${f.name}" wajib diisi`)
      continue
    }

    const raw = body[f.name]

    if (f.type === 'Boolean' && raw !== '' && raw !== null && raw !== undefined) {
      data[f.name] = raw === true || raw === 'true'
      continue
    }

    const blank = raw === '' || raw === null || raw === undefined
    if (blank) {
      if (f.nullable) data[f.name] = null
      else if (f.hasDefault) continue
      else throw new InputError(`Kolom "${f.name}" wajib diisi`)
      continue
    }

    switch (f.type) {
      case 'Int': {
        const n = Number(raw)
        if (!Number.isInteger(n)) throw new InputError(`Kolom "${f.name}" harus bilangan bulat`)
        data[f.name] = n
        break
      }
      case 'Float': {
        const n = Number(raw)
        if (!Number.isFinite(n)) throw new InputError(`Kolom "${f.name}" harus berupa angka`)
        data[f.name] = n
        break
      }
      case 'Decimal': {
        const n = Number(raw)
        if (!Number.isFinite(n)) throw new InputError(`Kolom "${f.name}" harus berupa angka`)
        data[f.name] = String(raw)
        break
      }
      case 'String':
        data[f.name] = String(raw)
        break
      default: {
        // enum
        if (!f.options?.includes(String(raw))) {
          throw new InputError(`Nilai "${String(raw)}" tidak valid untuk kolom "${f.name}"`)
        }
        data[f.name] = String(raw)
      }
    }
  }
  return data
}
