import {
  buildRegister,
  buildRemove,
  buildSetActive,
  buildUpdate,
  readPolicy,
  validateBounds,
} from '@torch/sdk'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { chain } from '@/lib/chain'
import { jsonError, jsonOk } from '@/lib/http'

export const dynamic = 'force-dynamic'

const account = z
  .string()
  .regex(/^G[A-Z2-7]{55}$/, 'must be a Stellar account address starting with G')
const contract = z.string().regex(/^C[A-Z2-7]{55}$/, 'must be a contract address starting with C')

const bodySchema = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('register'),
      address: account,
      target: contract,
      threshold: z.number().int(),
      extendTo: z.number().int(),
    })
    .strict(),
  z
    .object({
      action: z.literal('update'),
      address: account,
      policyId: z.number().int().min(0),
      threshold: z.number().int(),
      extendTo: z.number().int(),
    })
    .strict(),
  z
    .object({
      action: z.literal('pause'),
      address: account,
      policyId: z.number().int().min(0),
    })
    .strict(),
  z
    .object({
      action: z.literal('resume'),
      address: account,
      policyId: z.number().int().min(0),
    })
    .strict(),
  z
    .object({
      action: z.literal('remove'),
      address: account,
      policyId: z.number().int().min(0),
    })
    .strict(),
])

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { error: 'InvalidBody', message: 'The request body must be JSON.' },
      { status: 400 },
    )
  }

  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'InvalidBody',
        message: parsed.error.issues[0]?.message ?? 'The request body is invalid.',
        details: parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
      },
      { status: 400 },
    )
  }

  try {
    const { server, network } = chain()
    const input = parsed.data

    if (input.action === 'register') {
      const boundsCheck = validateBounds(input.threshold, input.extendTo)
      if (!boundsCheck.ok) {
        return NextResponse.json(
          { error: 'InvalidBounds', message: boundsCheck.message, details: boundsCheck.field },
          { status: 400 },
        )
      }
      const prepared = await buildRegister({
        server,
        network,
        owner: input.address,
        target: input.target,
        threshold: input.threshold,
        extendTo: input.extendTo,
      })
      return jsonOk({ ...prepared, networkPassphrase: network.networkPassphrase })
    }

    const policy = await readPolicy(server, network, input.policyId)
    if (policy.owner !== input.address) {
      return NextResponse.json(
        {
          error: 'NotOwner',
          message: 'The connected wallet is not the owner of this policy.',
          details: null,
        },
        { status: 403 },
      )
    }

    if (input.action === 'update') {
      const boundsCheck = validateBounds(input.threshold, input.extendTo)
      if (!boundsCheck.ok) {
        return NextResponse.json(
          { error: 'InvalidBounds', message: boundsCheck.message, details: boundsCheck.field },
          { status: 400 },
        )
      }
      const prepared = await buildUpdate({
        server,
        network,
        owner: input.address,
        policy,
        threshold: input.threshold,
        extendTo: input.extendTo,
      })
      return jsonOk({ ...prepared, networkPassphrase: network.networkPassphrase })
    }

    if (input.action === 'pause' || input.action === 'resume') {
      if (input.action === 'pause' && !policy.active) {
        return NextResponse.json(
          { error: 'NoChange', message: 'Policy is already paused.', details: null },
          { status: 400 },
        )
      }
      if (input.action === 'resume' && policy.active) {
        return NextResponse.json(
          { error: 'NoChange', message: 'Policy is already active.', details: null },
          { status: 400 },
        )
      }
      const prepared = await buildSetActive({
        server,
        network,
        owner: input.address,
        policy,
        active: input.action === 'resume',
      })
      return jsonOk({ ...prepared, networkPassphrase: network.networkPassphrase })
    }

    const prepared = await buildRemove({
      server,
      network,
      owner: input.address,
      policy,
    })
    return jsonOk({ ...prepared, networkPassphrase: network.networkPassphrase })
  } catch (error) {
    return jsonError(error, 400)
  }
}
