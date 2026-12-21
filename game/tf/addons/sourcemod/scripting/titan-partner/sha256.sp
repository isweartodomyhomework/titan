// titan-partner: SHA-256 over bytes (a NUL byte is data here, unlike
// titan-api/sha256.sp) and HMAC-SHA256 for the report signature
// (apps/server/src/services/partner-xp/keys.ts holds the same vector as
// sm_titan_partner_selftest).

static int g_K[64] = {
	0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
	0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
	0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
	0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
	0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
	0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
	0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
	0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
};

enum struct Sha256Ctx
{
	int h[8];
	int buf[64];
	int used;
	int bytes;
}

static int Rotr(int x, int n)
{
	return (x >>> n) | (x << (32 - n));
}

void Sha256_Init(Sha256Ctx ctx)
{
	ctx.h[0] = 0x6a09e667;
	ctx.h[1] = 0xbb67ae85;
	ctx.h[2] = 0x3c6ef372;
	ctx.h[3] = 0xa54ff53a;
	ctx.h[4] = 0x510e527f;
	ctx.h[5] = 0x9b05688c;
	ctx.h[6] = 0x1f83d9ab;
	ctx.h[7] = 0x5be0cd19;
	ctx.used = 0;
	ctx.bytes = 0;
}

static void Sha256_Block(Sha256Ctx ctx)
{
	int w[64];
	for (int t = 0; t < 16; t++)
	{
		w[t] = (ctx.buf[t * 4] << 24) | (ctx.buf[t * 4 + 1] << 16) | (ctx.buf[t * 4 + 2] << 8) | ctx.buf[t * 4 + 3];
	}
	for (int t = 16; t < 64; t++)
	{
		int s0 = Rotr(w[t - 15], 7) ^ Rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
		int s1 = Rotr(w[t - 2], 17) ^ Rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
		w[t] = w[t - 16] + s0 + w[t - 7] + s1;
	}
	int a = ctx.h[0], b = ctx.h[1], c = ctx.h[2], d = ctx.h[3];
	int e = ctx.h[4], f = ctx.h[5], g = ctx.h[6], hh = ctx.h[7];
	for (int t = 0; t < 64; t++)
	{
		int S1 = Rotr(e, 6) ^ Rotr(e, 11) ^ Rotr(e, 25);
		int ch = (e & f) ^ (~e & g);
		int temp1 = hh + S1 + ch + g_K[t] + w[t];
		int S0 = Rotr(a, 2) ^ Rotr(a, 13) ^ Rotr(a, 22);
		int maj = (a & b) ^ (a & c) ^ (b & c);
		int temp2 = S0 + maj;
		hh = g;
		g = f;
		f = e;
		e = d + temp1;
		d = c;
		c = b;
		b = a;
		a = temp1 + temp2;
	}
	ctx.h[0] += a;
	ctx.h[1] += b;
	ctx.h[2] += c;
	ctx.h[3] += d;
	ctx.h[4] += e;
	ctx.h[5] += f;
	ctx.h[6] += g;
	ctx.h[7] += hh;
}

void Sha256_Byte(Sha256Ctx ctx, int value)
{
	ctx.buf[ctx.used] = value & 0xFF;
	ctx.used++;
	ctx.bytes++;
	if (ctx.used == 64)
	{
		Sha256_Block(ctx);
		ctx.used = 0;
	}
}

/** The first `len` bytes of `data` (a string, or raw bytes with NULs). */
void Sha256_Update(Sha256Ctx ctx, const char[] data, int len)
{
	for (int i = 0; i < len; i++)
	{
		Sha256_Byte(ctx, view_as<int>(data[i]) & 0xFF);
	}
}

/** Finishes the hash: 32 digest bytes (0..255) into `digest`. */
void Sha256_Final(Sha256Ctx ctx, int digest[32])
{
	int bits = ctx.bytes * 8;
	Sha256_Byte(ctx, 0x80);
	while (ctx.used != 56)
	{
		Sha256_Byte(ctx, 0);
	}
	// 64-bit big-endian length: reports are far below 512 MB, so the top half is 0.
	for (int i = 0; i < 4; i++)
	{
		Sha256_Byte(ctx, 0);
	}
	for (int shift = 24; shift >= 0; shift -= 8)
	{
		Sha256_Byte(ctx, (bits >>> shift) & 0xFF);
	}
	for (int i = 0; i < 8; i++)
	{
		digest[i * 4] = (ctx.h[i] >>> 24) & 0xFF;
		digest[i * 4 + 1] = (ctx.h[i] >>> 16) & 0xFF;
		digest[i * 4 + 2] = (ctx.h[i] >>> 8) & 0xFF;
		digest[i * 4 + 3] = ctx.h[i] & 0xFF;
	}
}

void DigestHex(const int digest[32], char[] out, int maxlen)
{
	static const char HEX[] = "0123456789abcdef";
	int n = 0;
	for (int i = 0; i < 32 && n + 2 < maxlen; i++)
	{
		out[n++] = HEX[(digest[i] >> 4) & 0xF];
		out[n++] = HEX[digest[i] & 0xF];
	}
	out[n] = '\0';
}

/** Lowercase hex SHA-256 of the first `len` bytes of `data`. */
void Sha256Hex(const char[] data, int len, char[] out, int maxlen)
{
	Sha256Ctx ctx;
	Sha256_Init(ctx);
	Sha256_Update(ctx, data, len);
	int digest[32];
	Sha256_Final(ctx, digest);
	DigestHex(digest, out, maxlen);
}

/** Lowercase hex HMAC-SHA256 of `msg` with `key` (at most 64 bytes, as the API's keys are). */
void HmacSha256Hex(const char[] key, const char[] msg, char[] out, int maxlen)
{
	int keyLen = strlen(key);
	int pad[64];
	for (int i = 0; i < 64; i++)
	{
		pad[i] = 0;
		if (i < keyLen)
		{
			pad[i] = view_as<int>(key[i]) & 0xFF;
		}
	}
	Sha256Ctx inner;
	Sha256_Init(inner);
	for (int i = 0; i < 64; i++)
	{
		Sha256_Byte(inner, pad[i] ^ 0x36);
	}
	Sha256_Update(inner, msg, strlen(msg));
	int innerDigest[32];
	Sha256_Final(inner, innerDigest);

	Sha256Ctx outer;
	Sha256_Init(outer);
	for (int i = 0; i < 64; i++)
	{
		Sha256_Byte(outer, pad[i] ^ 0x5c);
	}
	for (int i = 0; i < 32; i++)
	{
		Sha256_Byte(outer, innerDigest[i]);
	}
	int digest[32];
	Sha256_Final(outer, digest);
	DigestHex(digest, out, maxlen);
}
