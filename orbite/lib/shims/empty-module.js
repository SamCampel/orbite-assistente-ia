// Módulo vazio usado no build (veja next.config.js).
// O unzipper (dependência interna do exceljs) tem um trecho que lê zips do
// Amazon S3 e faz require('@aws-sdk/client-s3'). O Orbite nunca usa esse
// trecho, então o pacote da AWS não é instalado: o build aponta para cá.
module.exports = {}
