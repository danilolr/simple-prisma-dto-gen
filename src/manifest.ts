import { GeneratorManifest } from '@prisma/generator-helper'

const { version } = require('../package.json') as { version: string }

export function onManifest(): GeneratorManifest {
  return {
    prettyName: 'Simple Prisma DTO Generator',
    version,
    defaultOutput: './generated-classes',
  }
}
