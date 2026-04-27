import { DMMF } from '@prisma/generator-helper'

export type TypeMapContext = 'dto' | 'insertDto'

export function mapPrismaTypeToTypeScript(field: DMMF.Field, context: TypeMapContext = 'dto'): string {
  if (field.kind === 'enum') {
    return withListSuffix(`${field.type}Enum`, field.isList)
  }

  switch (field.type) {
    case 'String':
      return withListSuffix('string', field.isList)
    case 'Int':
    case 'Float':
    case 'Decimal':
      return withListSuffix('number', field.isList)

    case 'BigInt':
      return withListSuffix('bigint', field.isList)

    case 'Boolean':
      return withListSuffix('boolean', field.isList)
    case 'DateTime':
      return withListSuffix('Date', field.isList)
    case 'Json':
      return mapJsonType(field, context)
    case 'Bytes':
      return withListSuffix('Uint8Array', field.isList)
    default:
      return withListSuffix(String(field.type), field.isList)
  }
}

function withListSuffix(type: string, isList: boolean): string {
  return isList ? `${type}[]` : type
}

function mapJsonType(field: DMMF.Field, context: TypeMapContext): string {
  if (context === 'dto') {
    return withListSuffix('Prisma.JsonValue', field.isList)
  }

  if (field.isList) {
    return 'Prisma.InputJsonValue[]'
  }

  if (!field.isRequired) {
    return 'Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput'
  }

  return 'Prisma.InputJsonValue'
}
