import { GeneratorOptions } from "@prisma/generator-helper"
import { FileGenUtil } from "./utils/file.util"

export async function generatePrismaServiceFile(options: GeneratorOptions) {
    const outputDir = options.generator.output!.value!
    const file = new FileGenUtil(outputDir!)
    var prismaClientImportPath = options.generator.config['customPrismaClientImportPath'] || "@prisma/client"
    file.addLine('headers', `// This file is auto-generated. Do not edit manually.`)

    file.addLine('import', `import { Injectable, OnModuleInit } from '@nestjs/common'`)
    if (options.generator.config['databaseType'] === "postgresql") {
        file.addLine('import', `import { PrismaPg } from '@prisma/adapter-pg'`)
    } else {
        file.addLine('import', `import { PrismaMariaDb } from '@prisma/adapter-mariadb'`)
    }

    file.addLine('import', `import { PrismaClient } from "${prismaClientImportPath}"`)

    file.addLine('class', `@Injectable()`)
    file.addLine('class', `export class PrismaService extends PrismaClient implements OnModuleInit {\n`)
    file.addLine('class', `    constructor() {`)
    file.addLine('class', `        const connectionString = process.env.DATABASE_URL!`)
    file.addLine('class', `        const url = new URL(connectionString)`)    

    if (options.generator.config['databaseType'] === "postgresql") {
        file.addLine('class', `        const schema = url.searchParams.get('schema') || 'public'`)
        file.addLine('class', `        const adapter = new PrismaPg({ connectionString }, { schema })`)
    } else {
        file.addLine('class', `        const adapter = new PrismaMariaDb({`)
        file.addLine('class', `            host: url.hostname,`)
        file.addLine('class', `            user: url.username,`)
        file.addLine('class', `            password: url.password,`)
        file.addLine('class', `            database: url.pathname.substring(1),`)
        file.addLine('class', `            port: Number(url.port || 3306),`)
        file.addLine('class', `        })`)
    }

    file.addLine('class', `        super({adapter})`)
    file.addLine('class', `    }\n`)

    file.addLine('class', `    async onModuleInit() {`)
    file.addLine('class', `        await this.$connect()`)
    file.addLine('class', `    }\n`)
    file.addLine('class', `}`)

    await file.saveToFile(['headers', 'import', 'class'], `service/prisma.service.ts`)
}