#!/usr/bin/env node
import { generatorHandler } from '@prisma/generator-helper'
import { onGenerate } from './generator'
import { onManifest } from './manifest'

generatorHandler({
  onManifest,
  async onGenerate(options) {
    await onGenerate(options)
  },
})
