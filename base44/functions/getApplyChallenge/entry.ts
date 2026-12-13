import { createBotChallenge } from '../../shared/recruitmentSecurity.ts';

export default async function (_req: Request): Promise<Response> {
  try {
    const challenge = await createBotChallenge();
    return Response.json(challenge, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error: any) {
    return Response.json(
      { error: error?.message || 'Could not generate security check.' },
      { status: 500 }
    );
  }
}
