import { createServer } from 'node:https'
import { networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { getCertificate } from '@vitejs/plugin-basic-ssl'
import type { Plugin, PreviewServer, ViteDevServer } from 'vite'

/** Adapters of virtual machines and containers: nobody on the Wi-Fi gets here through them. */
const VIRTUAL = /vethernet|virtual|vmware|vmnet|docker|wsl|hyper-v|^(br-|veth|virbr)/i

const addresses = () => Object.entries(networkInterfaces()).flatMap(([name, all = []]) =>
  VIRTUAL.test(name) ? [] : all.filter(a => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map(a => a.address))

/**
 * Serves the project over HTTPS to the local network too, beside the usual http://localhost.
 * Browsers only offer WebGPU on secure pages, and a plain http address of the network is not one.
 */
export function lanHttps(first = 5443): Plugin {
  const open = async (server: ViteDevServer | PreviewServer) => {
    const main = server.httpServer
    if (!main) return
    const pem = await getCertificate(join(server.config.cacheDir, 'lan-https'), 'ophelia')
    const secure = createServer({ key: pem, cert: pem }, server.middlewares)
    // Live reload arrives here as well, and Vite's own server attends it.
    secure.on('upgrade', (...request) => main.emit('upgrade', ...request))
    main.once('close', () => { secure.close(); secure.closeAllConnections() })

    // It opens after Vite's own server: on a restart the old one has let go of the port by then.
    let port = first
    const ready = new Promise<boolean>(done => {
      secure.on('error', (error: NodeJS.ErrnoException) => {
        if (error.code === 'EADDRINUSE' && port < first + 20) return void secure.listen(++port, '0.0.0.0')
        server.config.logger.error(`HTTPS for the local network is off: ${error.message}`)
        done(false)
      })
      secure.once('listening', () => done(true))
      main.once('listening', () => secure.listen(port, '0.0.0.0'))
    })

    const print = server.printUrls.bind(server)
    server.printUrls = () => {
      print()
      ready.then(on => {
        if (!on) return
        const all = addresses()
        for (const address of all) server.config.logger.info(`  ➜  Wi-Fi:   https://${address}:${port}/`)
        if (!all.length) server.config.logger.info('  ➜  Wi-Fi:   no network found')
      })
    }
  }
  return { name: 'lan-https', apply: (_, { command, isPreview }) => command === 'serve' || !!isPreview, configureServer: open, configurePreviewServer: open }
}
