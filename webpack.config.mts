import CopyPlugin from 'copy-webpack-plugin'
import { resolve } from 'path'
import TsconfigPathsPlugin from 'tsconfig-paths-webpack-plugin'
import webpack, { type ConfigurationFactory } from 'webpack'
import ForkTsCheckerPlugin from 'fork-ts-checker-webpack-plugin'

const config: ConfigurationFactory = (env, argv) => ({
  mode: getMode(argv.mode),
  entry: './src/core/entry.ts',
  output: {
    path: resolve(import.meta.dirname, argv.mode === 'production' ? '.' : testPluginRoute),
    filename: 'main.js',
    libraryTarget: 'commonjs',
  },
  resolve: {
    extensions: ['.ts', '.js'],
    plugins: [new TsconfigPathsPlugin]
  },
  target: 'web',
  module: {
    rules: [
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader']
      },
      {
        test: /\.ts$/,
        loader: 'esbuild-loader'
      }
    ],
  },
  plugins: [
    { apply: rejectNodeGlobals },
    new webpack.optimize.LimitChunkCountPlugin({ maxChunks: 1 }),
    new CopyPlugin({
      patterns: [
        { from: 'styles.css', to: '.' },
        { from: 'manifest.json', to: '.' },
      ]
    }),
    new ForkTsCheckerPlugin
  ],
  externals: {
    electron: 'commonjs electron',
    obsidian: 'commonjs obsidian',
  },
  devtool: argv.mode === 'production' && 'eval-source-map',
  optimization: { splitChunks: false }
})
export default config

function rejectNodeGlobals(compiler: webpack.Compiler) {
  compiler.hooks.normalModuleFactory.tap('RejectNodeGlobals', factory => {
    for (const type of ['javascript/auto', 'javascript/esm', 'javascript/dynamic']) {
      factory.hooks.parser.for(type).tap('RejectNodeGlobals', parser => {
        if (!(parser instanceof webpack.javascript.JavascriptParser)) throw new Error(`Expected JavaScript parser for ${type}`)
        for (const name of ['Buffer', 'process', 'global', '__dirname', '__filename', 'setImmediate', 'clearImmediate']) {
          parser.hooks.expression.for(name).tap({ name: 'RejectNodeGlobals', stage: -10000 }, expression => {
            const error = new webpack.WebpackError(`Unsupported Node global: ${name}`)
            error.loc = parser.getLocation(expression)
            parser.state.module.addError(error)
          })
        }
      })
    }
  })
}

function getMode(mode: string) {
  if (['development', 'production'].includes(mode))
    return mode as 'development' | 'production'
  else
    throw 'Expected --mode development or production'
}

const testPluginRoute = 'test-vault/.obsidian/plugins/obsidian-mindmap-nextgen'
