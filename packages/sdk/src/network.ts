import { Contract, rpc } from '@stellar/stellar-sdk'
import type { Network } from './types'

export function serverFor(network: Network): rpc.Server {
  return new rpc.Server(network.rpcUrl, {
    allowHttp: network.rpcUrl.startsWith('http://'),
  })
}

export function contractFor(network: Network): Contract {
  return new Contract(network.contractId)
}

export const TESTNET: Network = {
  rpcUrl: 'https://soroban-testnet.stellar.org',
  networkPassphrase: 'Test SDF Network ; September 2015',
  contractId: 'CAPABMYRGX54YT5DODZL43ZMA73HEUZOGAD6DKHD2LZ7RMAPMGVARD5P',
}
