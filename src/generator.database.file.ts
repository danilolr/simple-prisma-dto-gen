import { GeneratorOptions } from "@prisma/generator-helper"
import { FileGenUtil } from "./utils/file.util"
import { toDotCase } from "./utils/formatName"

export async function generateDatabaseModelFile(options: GeneratorOptions) {
    const outputDir = options.generator.output!.value!
    const file = new FileGenUtil(outputDir!)
    const generatePrismaService = options.generator.config['generatePrismaService'] === 'true'
    let entityNames = ''
    for (const model of options.dmmf.datamodel.models) {
        entityNames += `, ${model.name}`
    }
    file.addLine('headers', `// This file is auto-generated. Do not edit manually.`)
    var prismaClientImportPath = options.generator.config['customPrismaClientImportPath'] || "@prisma/client"

    file.addLine('imports', `import { Prisma${entityNames} } from "${prismaClientImportPath}"`)
    if (generatePrismaService) {
        file.addLine('imports', `import { PrismaService } from "./prisma.service"`)
    } else {
        file.addLine('imports', `import { PrismaClient } from "${prismaClientImportPath}"`)
    }
    file.addLine('class', `export class DatabaseGenService {\n`)
    file.addLine('class', `  constructor(protected prisma: ${generatePrismaService ? 'PrismaService' : 'PrismaClient'}) {}`)

    for (const model of options.dmmf.datamodel.models) {
        file.addLine('class', `\n  // CRUD for ${model.name}`)
        file.addLine('imports', `import { ${model.name}InsertDto } from "../insert.dtos/${toDotCase(model.name)}.insert.dto"`)
        await generateModelOperations(options, file, model)

    }
    file.addLine('class', `}`)
    await file.saveToFile(['headers', 'imports', 'class'], `service/database.gen.ts`)
}

async function generateModelOperations(options: GeneratorOptions, file: FileGenUtil, model: any) {
    const modelFirstLow = model.name.charAt(0).toLowerCase() + model.name.slice(1);
    const activeField = options.generator.config['activeField']
    file.addLine('class', `  async findOne${model.name}(`)
    file.addLine('class', `      where: Prisma.${model.name}WhereUniqueInput,`)
    file.addLine('class', `      options?: { select?: Prisma.${model.name}Select }`)
    file.addLine('class', `  ) {`)
    if (activeField == null) {
        file.addLine('class', `      return this.prisma.${modelFirstLow}.findUnique({`)
        file.addLine('class', `          where,`)
        file.addLine('class', `          ...options,`)
        file.addLine('class', `      })`)
    } else {
        file.addLine('class', `      const select = options?.select ? { ...options.select, ${activeField}: true } : undefined`)
        file.addLine('class', `      const result = await this.prisma.${modelFirstLow}.findUnique({`)
        file.addLine('class', `          where,`)
        file.addLine('class', `          ...options,`)
        file.addLine('class', `          ...(select ? { select } : {}),`)
        file.addLine('class', `      })`)
        file.addLine('class', `      if (!result || !result.${activeField}) {`)
        file.addLine('class', `          return null`)
        file.addLine('class', `      }`)
        file.addLine('class', `      if (options?.select) {`)
        file.addLine('class', `          const { ${activeField}: _ignored, ...safeResult } = result as any`)
        file.addLine('class', `          return safeResult`)
        file.addLine('class', `      }`)
        file.addLine('class', `      return result`)
    }
    file.addLine('class', `  }\n`)

    file.addLine('class', `  async findMany${model.name}(params: {`)
    file.addLine('class', `    skip?: number`)
    file.addLine('class', `    take?: number`)
    file.addLine('class', `    cursor?: Prisma.${model.name}WhereUniqueInput`)
    file.addLine('class', `    where?: Prisma.${model.name}WhereInput`)
    file.addLine('class', `    orderBy?: Prisma.${model.name}OrderByWithRelationInput`)
    file.addLine('class', `  }) {`)
    file.addLine('class', `    const { skip, take, cursor, where, orderBy } = params`)
    file.addLine('class', `    return this.prisma.${modelFirstLow}.findMany({`)
    file.addLine('class', `        skip,`)
    file.addLine('class', `        take,`)
    file.addLine('class', `        cursor,`)
    if (activeField == null) {
        file.addLine('class', `        where,`)
    } else {
        file.addLine('class', `        where: { ...where, ${activeField}: true },`)
    }

    file.addLine('class', `        orderBy,`)
    file.addLine('class', `    })`)
    file.addLine('class', `  }\n`)

    file.addLine('class', `  async create${model.name}(data: ${model.name}InsertDto): Promise<${model.name}> {`)
    file.addLine('class', `     return this.prisma.${modelFirstLow}.create({`)
    file.addLine('class', `       data : {`)
    for (const field of model.fields) {
        if (field.kind === 'scalar' && !field.isId && !field.isReadOnly) {
            if (isRelationFromField(model, field.name)) {
                continue
            }
            addCreateDataAssignment(file, field)
        }
        if (field.kind === 'enum') {
            addCreateDataAssignment(file, field)
        }

        if (field.kind === 'object' && field.relationFromFields.length > 0) {
            const relationField = field.relationFromFields[0]
            if (field.isRequired) {
                file.addLine('class', `          ${field.name}: { connect: { ${field.relationToFields[0]}: data.${relationField} } },`)
            } else {
                file.addLine('class', `          ${field.name}: data.${relationField} ? { connect: { ${field.relationToFields[0]}: data.${relationField} } } : undefined,`)
            }
        }
    }
    file.addLine('class', `       }`)
    file.addLine('class', `     })`)
    file.addLine('class', `  }\n`)

    file.addLine('class', `  async update${model.name}(params: {`)
    file.addLine('class', `    where: Prisma.${model.name}WhereUniqueInput;`)
    file.addLine('class', `    data: Prisma.${model.name}UpdateInput;`)
    file.addLine('class', `    }): Promise<${model.name}> {`)
    file.addLine('class', `    const { where, data } = params`)
    file.addLine('class', `    return this.prisma.${modelFirstLow}.update({`)
    file.addLine('class', `      data,`)
    file.addLine('class', `      where,`)
    file.addLine('class', `    })`)
    file.addLine('class', `  }\n`)

    if (activeField == null) {
        file.addLine('class', `  async delete${model.name}(where: Prisma.${model.name}WhereUniqueInput): Promise<${model.name}> {`)
        file.addLine('class', `    return this.prisma.${modelFirstLow}.delete({`)
        file.addLine('class', `      where,`)
        file.addLine('class', `    })`)
        file.addLine('class', `  }\n`)
    } else {
        file.addLine('class', `  async delete${model.name}(where: Prisma.${model.name}WhereUniqueInput): Promise<${model.name}> {`)
        file.addLine('class', `    return this.prisma.${modelFirstLow}.update({`)
        file.addLine('class', `      data: { ${activeField}: false },`)
        file.addLine('class', `      where,`)
        file.addLine('class', `    })`)
        file.addLine('class', `  }`)
    }

}

function addCreateDataAssignment(file: FileGenUtil, field: any) {
    if (!field.isRequired || field.hasDefaultValue) {
        file.addLine('class', `          ...(data.${field.name} !== undefined ? { ${field.name}: data.${field.name} } : {}),`)
        return
    }

    file.addLine('class', `          ${field.name}: data.${field.name},`)
}

function isRelationFromField(model: any, fieldName: string): boolean {
    return model.fields.some((field: any) => {
        return field.kind === 'object'
            && field.relationFromFields
            && field.relationFromFields.includes(fieldName)
    })
}
