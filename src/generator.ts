import { DMMF, GeneratorOptions } from '@prisma/generator-helper'
import { toDotCase } from './utils/formatName'
import { mapPrismaTypeToTypeScript } from './utils/mapType'
import { ensureDirectoryExists, FileGenUtil } from './utils/file.util'
import * as fs from 'fs/promises'
import * as path from 'path'
import { generateDatabaseModelFile } from './generator.database.file'
import { generatePrismaServiceFile } from './generator.prisma.service'

export async function onGenerate(options: GeneratorOptions) {
    const outputDir = options.generator.output!.value!
    await ensureDirectoryExists(outputDir!)
    await ensureDirectoryExists(`${outputDir}/dtos`)
    await ensureDirectoryExists(`${outputDir}/insert.dtos`)
    await ensureDirectoryExists(`${outputDir}/enums`)
    await ensureDirectoryExists(`${outputDir}/service`)

    for (const e of options.dmmf.datamodel.enums) {
        await generateEnumString(options, e)
    }
    for (const model of options.dmmf.datamodel.models) {
        await generateDtoClassString(options, model)
        await generateInsertDtoClassString(options, model)
    }
    await generateDatabaseModelFile(options)
    if (options.generator.config['generatePrismaService'] === 'true') {
        await generatePrismaServiceFile(options)
    }
    const modelFilePath = path.join(outputDir, "model.json");
    await fs.writeFile(modelFilePath, JSON.stringify(options.dmmf, null, 2));
}

function generateEnumString(options: GeneratorOptions, e: any) {
    const outputDir = options.generator.output!.value
    const file = new FileGenUtil(outputDir!)
    file.addLine('headers', `// This file is auto-generated. Do not edit manually.`)
    file.addLine('enum', `export enum ${e.name}Enum {`)
    for (const value of e.values) {
        file.addLine('enum', `  ${value.name.trim()} = "${value.name}",`)
    }
    file.addLine('enum', `}`)
    return file.saveToFile(['headers', 'enum'], `enums/${toDotCase(e.name)}.enum.ts`)
}

async function generateDtoClassString(options: GeneratorOptions, model: any) {
    const outputDir = options.generator.output!.value!
    const file = new FileGenUtil(outputDir!)
    file.addLine('headers', `// This file is auto-generated. Do not edit manually.`)
    file.addLine('imports', `import { ApiProperty } from "@nestjs/swagger"`)
    file.addLine('class', `export class ${model.name}Dto {`)

    const fields = model.fields.filter((f: DMMF.Field) => f.kind === 'scalar' || f.kind === 'enum')
    if (fields.some((field: DMMF.Field) => field.type === 'Json')) {
        addPrismaImport(file, options)
    }

    for (const field of fields) {
        const mappedType = mapPrismaTypeToTypeScript(field, 'dto')
        const type = field.isRequired ? mappedType : `${mappedType} | null`
        const propertyInfo = getDtoSwaggerPropertyInfo(field, type)
        const name = field.name + (field.isRequired ? '' : '?')
        if (isFkIdField(field, model)) {
            continue;
        }

        file.addLine('class', `\n  @ApiProperty(${propertyInfo})\n  ${name}: ${type}`)
        if (field.kind === 'enum') {
            file.addLine('imports', `import { ${field.type}Enum } from "../enums/${toDotCase(field.type)}.enum"`)
        }
    }

    const importEntities = new Set<string>()
    const relationFields = model.fields.filter((f: DMMF.Field) => f.kind === 'object' || f.relationName)
    for (const field of relationFields) {
        const type = field.type
        const name = field.name + '?'
        file.addLine('class', `\n  @ApiProperty({ type: () => ${type}Dto, nullable: true${field.isList ? ', isArray: true' : '' }})`)
        file.addLine('class', `  ${name}: ${type}Dto${field.isList ? '[]' : ''}`)
        if (!importEntities.has(type)) {
            importEntities.add(type)
            if (type !== model.name) {
              file.addLine('imports', `import { ${type}Dto } from "./${toDotCase(type)}.dto"`)
            }
        }
    }

    file.addLine('class', `}`)

    await file.saveToFile(['headers', 'imports', 'class'], `dtos/${toDotCase(model.name)}.dto.ts`)
}

async function generateInsertDtoClassString(options: GeneratorOptions, model: any) {
    const outputDir = options.generator.output!.value!
    const file = new FileGenUtil(outputDir!)
    const useClassValidator = options.generator.config['useClassValidator'] === 'true'
    const classValidatorImports = new Set<string>()
    file.addLine('headers', `// This file is auto-generated. Do not edit manually.`)
    file.addLine('imports', `import { ApiProperty } from "@nestjs/swagger"`)

    const fields = model.fields.filter((f: DMMF.Field) => f.kind === 'scalar' || f.kind === 'enum')
    if (fields.some((field: DMMF.Field) => field.type === 'Json')) {
        addPrismaImport(file, options)
    }

    const fieldOutputs: string[] = []
    for (const field of fields) {
        if (field.isId && field.hasDefaultValue) {
            continue;
        }
        const type = mapPrismaTypeToTypeScript(field, 'insertDto')
        const name = field.name + (!field.isRequired || field.hasDefaultValue ? '?' : '')
        const propertyInfo = getInsertSwaggerPropertyInfo(field)
        const decorators = [`  @ApiProperty(${propertyInfo})`]
        if (useClassValidator) {
            const classValidatorInfo = getClassValidatorDecorators(field)
            for (const importName of classValidatorInfo.imports) {
                classValidatorImports.add(importName)
            }
            decorators.push(...classValidatorInfo.decorators.map((decorator) => `  ${decorator}`))
        }
        fieldOutputs.push(`\n${decorators.join('\n')}\n  ${name}: ${type}`)
        if (field.kind === 'enum') {
            file.addLine('imports', `import { ${field.type}Enum } from "../enums/${toDotCase(field.type)}.enum"`)
        }
    }

    if (classValidatorImports.size > 0) {
        file.addLine('imports', `import { ${Array.from(classValidatorImports).sort().join(', ')} } from "class-validator"`)
    }

    file.addLine('class', `export class ${model.name}InsertDto {`)
    for (const fieldOutput of fieldOutputs) {
        file.addLine('class', fieldOutput)
    }
    file.addLine('class', `}`)

    await file.saveToFile(['headers', 'imports', 'class'], `insert.dtos/${toDotCase(model.name)}.insert.dto.ts`)
}

function isFkIdField(field: any, model: any) {
    var r = model.fields.some((f: any) => f.name !== field.name && f.relationName && f.relationFromFields && f.relationFromFields.includes(field.name))
    return r
}

function getSwaggerPropertyType(type: string): string | null {
    const rawType = type.replace(' | null', '')
    const baseType = rawType.endsWith('[]') ? rawType.slice(0, -2) : rawType

    if (baseType === 'string') {
        return 'String'
    }
    if (baseType === 'number') {
        return 'Number'
    }
    if (baseType === 'boolean') {
        return 'Boolean'
    }
    if (baseType === 'Date') {
        return 'Date'
    }
    if (baseType === 'bigint') {
        return 'BigInt'
    }
    if (baseType === 'Prisma.JsonValue' || baseType === 'Prisma.InputJsonValue') {
        return 'Object'
    }

    return null
}

function getDtoSwaggerPropertyInfo(field: DMMF.Field, type: string): string {
    const properties: string[] = []

    if (!field.isRequired) {
        properties.push('required: false')
        properties.push('nullable: true')
    }

    if (field.kind === 'enum') {
        properties.push(`enum: ${field.type}Enum`)
    } else {
        const propType = getSwaggerPropertyType(type)
        if (propType) {
            properties.push(`type: () => ${propType}`)
        }
    }
    if (field.isList) {
        properties.push('isArray: true')
    }

    return properties.length > 0 ? `{${properties.join(', ')}}` : ''
}

function getInsertSwaggerPropertyInfo(field: DMMF.Field): string {
    const properties: string[] = []

    if (!field.isRequired || field.hasDefaultValue) {
        properties.push('required: false')
    }
    if (!field.isRequired) {
        properties.push('nullable: true')
    }
    if (field.type === 'Json') {
        properties.push('type: () => Object')
    }
    if (field.kind === 'enum') {
        properties.push(`enum: ${field.type}Enum`)
    }
    if (field.isList) {
        properties.push('isArray: true')
    }

    return properties.length > 0 ? `{${properties.join(', ')}}` : ''
}

function addPrismaImport(file: FileGenUtil, options: GeneratorOptions) {
    const prismaClientImportPath = options.generator.config['customPrismaClientImportPath'] || '@prisma/client'
    file.addLine('imports', `import { Prisma } from "${prismaClientImportPath}"`)
}

function getClassValidatorDecorators(field: DMMF.Field): { decorators: string[], imports: string[] } {
    const decorators: string[] = []
    const imports = new Set<string>()

    if (!field.isRequired || field.hasDefaultValue) {
        decorators.push('@IsOptional()')
        imports.add('IsOptional')
    }

    if (field.isList) {
        decorators.push('@IsArray()')
        imports.add('IsArray')
    }

    const eachArg = field.isList ? '{ each: true }' : ''
    const fieldType = field.kind === 'enum' ? 'Enum' : field.type

    switch (fieldType) {
        case 'String':
            decorators.push(formatDecorator('IsString', eachArg))
            imports.add('IsString')
            if (field.isRequired && !field.hasDefaultValue && !field.isList) {
                decorators.push('@IsNotEmpty()')
                imports.add('IsNotEmpty')
            }
            break
        case 'Int':
            decorators.push(formatDecorator('IsInt', eachArg))
            imports.add('IsInt')
            break
        case 'Float':
        case 'Decimal':
            decorators.push(field.isList ? '@IsNumber({}, { each: true })' : '@IsNumber()')
            imports.add('IsNumber')
            break
        case 'BigInt':
            decorators.push(formatDecorator('IsInt', eachArg))
            imports.add('IsInt')
            break
        case 'Boolean':
            decorators.push(formatDecorator('IsBoolean', eachArg))
            imports.add('IsBoolean')
            break
        case 'DateTime':
            decorators.push(formatDecorator('IsDate', eachArg))
            imports.add('IsDate')
            break
        case 'Json':
            if (!field.isList) {
                decorators.push('@IsObject()')
                imports.add('IsObject')
            }
            break
        case 'Enum':
            decorators.push(`@IsEnum(${field.type}Enum${field.isList ? ', { each: true }' : ''})`)
            imports.add('IsEnum')
            break
    }

    return { decorators, imports: Array.from(imports) }
}

function formatDecorator(name: string, argument: string): string {
    return argument ? `@${name}(${argument})` : `@${name}()`
}
