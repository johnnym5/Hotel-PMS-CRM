type IpResponse = { ip?: string };

export async function verifyPremisesIp(
  allowedIp: string | undefined,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const expectedIp = allowedIp?.trim();
  if (!expectedIp) return;

  try {
    const response = await fetcher('https://api.ipify.org?format=json');
    if (!response.ok) throw new Error('IP service returned an error.');
    const data = await response.json() as IpResponse;
    if (data.ip !== expectedIp) {
      throw new Error(`Clock-In blocked: You must be on the premises network (${expectedIp}). Your IP: ${data.ip ?? 'unknown'}`);
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Clock-In blocked:')) throw error;
    throw new Error('Could not verify premises network IP.');
  }
}
