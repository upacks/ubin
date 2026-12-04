import { buildSync } from 'esbuild'
import { execSync } from 'child_process'
import { readFileSync, writeFileSync, cpSync, existsSync } from 'node:fs'
import { Now } from 'utils'

export const build_app = (cf) => {

    const { name, version, dir, port, debug, outDir, inDir, types, bundle, log, minify, sourcemap } = cf

    try {

        const key = `${Date.now()}`
        const input = `${inDir}/index.tsx`
        const output = `${outDir}/index.${key}.js`

        const startTime = performance.now()

        buildSync({
            entryPoints: [input],
            logLevel: debug ? "debug" : "warning",
            outfile: output,
            platform: "browser",
            format: 'cjs',
            bundle: bundle,
            minify: minify,
            sourcemap: sourcemap,
        })

        const endTime = performance.now()
        const duration = ((endTime - startTime) / 1000).toFixed(2)

        const staticDir = `${__dirname}/../static`
        const publicDir = `${dir}/public`
        const hasPublicIndex = existsSync(`${publicDir}/index.html`)

        // Default assets first; project's public/ (if it has its own index.html) overrides them
        cpSync(staticDir, `${dir}/dist`, { recursive: true })
        hasPublicIndex && cpSync(publicDir, `${dir}/dist`, { recursive: true })

        const htmlPath = hasPublicIndex ? `${publicDir}/index.html` : `${staticDir}/index.html`
        log.info(`Using ${hasPublicIndex ? 'project' : 'default'} index.html -> ${htmlPath}`)

        const html = readFileSync(htmlPath, "utf-8")
        let modify = String(html)
            .replace(`index.js`, `index.${key}.js`)
            .replace(`env.js`, `env.${key}.js`)
            .replace(`GearLink ©`, `GearLink © [ ${name} ➧ ${version} ➧ ${Now()} ] 🚀`)
        writeFileSync(`${dir}/dist/index.html`, modify)

        writeFileSync(`${dir}/dist/run.js`, `

            const path = require('path')
            const { writeFileSync, readdirSync, statSync, lstatSync } = require('node:fs')

            const { Sfy, decodeENV, log, moment } = require('utils')
            const { Host } = require('unet')

            const traverseDir = (dir, ls = []) => {

                const files = readdirSync(dir)
                files.forEach(file => {
                    let fullPath = path.join(dir, file)
                    if (lstatSync(fullPath).isDirectory()) { ls = traverseDir(fullPath, ls) }
                    else { ls.push(fullPath) }
                })

                ls.map(file => {
                    const stats = statSync(file)
                    const fileSizeInBytes = stats.size
                    const fileSizeInMegabytes = (fileSizeInBytes / (1024 * 1024)).toFixed(2)
                    const show = file.indexOf('.js') >= 0
                    show && log.info("..." + file.substring(file.length - 24, file.length) + " -> " + fileSizeInMegabytes + "mb bundle size / [" + moment(stats.mtime).fromNow() + "]")
                })

                return ls

            }

            traverseDir(__dirname)

            writeFileSync('./dist/env.${key}.js', "var env = " + Sfy(decodeENV()) + "; window.env = env;")

            log.success("Created at ${Now()} / Build in ${duration}s / Process " + process.pid + " / Port ${port}")

            new Host({ name: '${name}', port: ${port}, static: '${dir}' })

        `)

        types && execSync(`tsc --declaration --emitDeclarationOnly --outDir ${outDir} --baseUrl ${inDir}`)

    } catch (err) {

        log.warn(err.message)

    }

}