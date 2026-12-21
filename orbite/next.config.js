/** @type {import('next').NextConfig} */
const nextConfig = {
  turbopack: {
    resolveAlias: {
      // Só usado pelo leitor de zip do S3 no unzipper (via exceljs); o Orbite
      // não usa esse caminho. Ver lib/shims/empty-module.js.
      '@aws-sdk/client-s3': './lib/shims/empty-module.js',
    },
  },
}
module.exports = nextConfig
