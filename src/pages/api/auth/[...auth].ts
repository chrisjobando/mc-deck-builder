import { Auth } from '@auth/core';

import { authConfig } from '@/lib/authConfig';

import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ request }) => Auth(request, authConfig);
export const POST = GET;
