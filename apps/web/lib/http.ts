import { NextResponse } from 'next/server'
import { toTorchError } from '@torch/sdk'
import { EnvError } from './env'

export function jsonError(error: unknown, status = 502): NextResponse {
  if (error instanceof EnvError) {
    return NextResponse.json(
      { error: 'SetupRequired', message: error.message, details: null },
      { status: 503 },
    )
  }
  const decoded = toTorchError(error)
  const notFound = decoded.code === 4
  const httpStatus = notFound ? 404 : decoded.kind === 'validation' ? 400 : status
  return NextResponse.json(
    {
      error: notFound ? 'PolicyNotFound' : 'RequestFailed',
      message: decoded.message,
      code: decoded.code,
      neverReused: notFound,
      details: decoded.raw,
    },
    { status: httpStatus },
  )
}

export function jsonOk(body: unknown): NextResponse {
  return NextResponse.json(body, {
    headers: { 'cache-control': 'no-store' },
  })
}
