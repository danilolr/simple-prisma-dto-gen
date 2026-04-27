# Simple Prisma DTO Gen

Prisma generator focused on NestJS projects.

It generates:
- DTO classes for Prisma models
- Insert DTO classes
- Enum files
- A `DatabaseGenService` with CRUD helpers
- An optional `PrismaService`
- A `model.json` file with the Prisma DMMF

## Scope

This package is not a generic Prisma code generator.

Current assumptions:
- DTOs import `@nestjs/swagger`
- The optional generated `PrismaService` imports `@nestjs/common`
- The optional generated `PrismaService` uses `@prisma/adapter-mariadb` (or `@prisma/adapter-postgresql`)
- The generated service layer is designed for NestJS-style usage

Because of that, the package fits best in NestJS + Prisma projects.

## Generated Output

Given an output directory, the generator creates:

```text
<output>/
  dtos/
  insert.dtos/
  enums/
  service/
    database.gen.ts
    prisma.service.ts   # only when generatePrismaService = true
  model.json
```

## Installation

Install the generator and Prisma:

```bash
npm install --save-dev prisma @custom-generators/simple-prisma-dto-gen
npm install --save @prisma/client @nestjs/swagger
```

Install these only if you want the generated `PrismaService` for MariaDB/MySQL:

```bash
npm install --save @nestjs/common @prisma/adapter-mariadb mariadb dotenv
```

Install these only if you want the generated `PrismaService` for PostgreSQL:

```bash
npm install --save @nestjs/common @prisma/adapter-postgresql pg dotenv
```

Install this only if you want generated `InsertDto` classes to include `class-validator` decorators:

```bash
npm install --save class-validator class-transformer
```

## Prisma Schema Configuration

Example `schema.prisma`:

```prisma
generator client {
  provider   = "prisma-client"
  output     = "../src/generated/prisma"
  engineType = "library"
}

generator classGenerator {
  provider                     = "npx simple-prisma-dto-gen"
  output                       = "../src/gen.dto"
  customPrismaClientImportPath = "src/generated/prisma/client"
  generatePrismaService        = true
  databaseType                 = "postgresql"
  activeField                  = "active"
  useClassValidator            = "true"
}
```

## Generator Options

- `output`: target directory for generated files
- `customPrismaClientImportPath`: import path used in generated service files
- `generatePrismaService`: when `true`, generates `service/prisma.service.ts`; when `false`, `DatabaseGenService` depends directly on `PrismaClient`
- `databaseType`: database adapter used by generated `PrismaService`; supported values are `mariadb` and `postgresql`
- `activeField`: when set, generated `findOne*` and `findMany*` methods filter by this field set to `true`, and generated `delete*` methods perform soft delete by setting this field to `false`
- `useClassValidator`: when `true`, generated `InsertDto` classes include `class-validator` decorators

If `activeField` is not configured, generated `delete*` methods call Prisma `delete()`.

If `databaseType` is not configured, the generated `PrismaService` uses the MariaDB adapter.

## JSON Fields

Prisma `Json` fields are generated with Prisma's own JSON types.

For regular DTOs:

```ts
payload: Prisma.JsonValue
metadata?: Prisma.JsonValue | null
```

For `InsertDto` classes:

```ts
payload: Prisma.InputJsonValue
metadata?: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput
```

Generated files import `Prisma` only when the model has at least one `Json` field:

```ts
import { Prisma } from "src/generated/prisma/client"
```

Swagger metadata for `Json` fields is generated as `type: () => Object`. JSON arrays also receive `isArray: true`.

## Class Validator

When `useClassValidator = "true"`, generated `InsertDto` classes include decorators from `class-validator`.

Example output:

```ts
import { ApiProperty } from "@nestjs/swagger"
import { IsNotEmpty, IsOptional, IsString } from "class-validator"

export class UserInsertDto {

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  name: string

  @ApiProperty({required: false, nullable: true})
  @IsOptional()
  @IsString()
  nickname?: string
}
```

Current validator mapping:

- `String`: `IsString`; required strings without defaults also receive `IsNotEmpty`
- `Int` and `BigInt`: `IsInt`
- `Float` and `Decimal`: `IsNumber`
- `Boolean`: `IsBoolean`
- `DateTime`: `IsDate`
- `Json`: `IsObject` for non-array fields
- `Enum`: `IsEnum`
- list fields: `IsArray` and item validation with `each: true` when applicable
- optional fields and fields with defaults: `IsOptional`

## Usage

Initialize Prisma if needed:

```bash
npx prisma init
```

Configure your database connection, then introspect or maintain your schema as usual:

```bash
npx prisma db pull
```

Run generators:

```bash
npx prisma generate
```

The `provider` value must be an executable command that Prisma can run. For this package, use the published bin command, not the npm package name. Using `@custom-generators/simple-prisma-dto-gen` directly will fail because Prisma tries to execute that exact string in the shell.

If you prefer, you can still use the explicit executable path as a fallback:

```prisma
generator classGenerator {
  provider = "node node_modules/@custom-generators/simple-prisma-dto-gen/dist/bin.js"
}
```

## Release

Before publishing, make sure you are logged in to npm:

```bash
npm login
```

Run the build locally:

```bash
npm run build
```

Update the package version with one of npm's version commands:

```bash
npm version patch
```

Use `minor` or `major` instead of `patch` when the release contains broader changes:

```bash
npm version minor
npm version major
```

Publish the package:

```bash
npm publish
```

The package is configured with:

```json
{
  "files": [
    "dist"
  ],
  "prepublishOnly": "npm run build",
  "publishConfig": {
    "access": "public"
  }
}
```

Because of that, only the compiled `dist` directory is published, `npm publish` runs the build automatically before publishing, and the scoped package is published with public access.

After publishing, install or update the package in the consuming project:

```bash
npm install --save-dev @custom-generators/simple-prisma-dto-gen@latest
```

Then regenerate Prisma artifacts in the consuming project:

```bash
npx prisma generate
```

## NestJS Integration

If you generate `PrismaService`, load environment variables before the Nest app bootstraps:

```ts
import 'dotenv/config'
```

Example wrapper service:

```ts
import { Injectable } from "@nestjs/common"
import { DatabaseGenService } from "./gen.dto/service/database.gen"
import { PrismaService } from "./gen.dto/service/prisma.service"

@Injectable()
export class DatabaseService extends DatabaseGenService {
  constructor(prisma: PrismaService) {
    super(prisma)
  }
}
```

Register services in your module:

```ts
providers: [DatabaseService, PrismaService]
```

## Example

For a Prisma model like:

```prisma
model User {
  id     Int     @id @default(autoincrement())
  name   String
  active Boolean @default(true)
}
```

The generator will produce files similar to:
- `dtos/user.dto.ts`
- `insert.dtos/user.insert.dto.ts`
- `service/database.gen.ts`

And `DatabaseGenService` will include methods like:
- `findOneUser`
- `findManyUser`
- `createUser`
- `updateUser`
- `deleteUser`

## Limitations

- The generated DTOs are tailored to NestJS Swagger usage
- This package is intentionally opinionated and project-style driven
