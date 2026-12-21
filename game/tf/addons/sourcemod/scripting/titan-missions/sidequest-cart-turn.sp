// titan-missions: how the cart race's cart turns along its path (#1371).
// Pure maths, no entities, so tests/test-titan-missions-sidequests-pickups.sp
// can include it. Angles are Source's: yaw and pitch in degrees, a negative
// pitch is nose up.

/** `angle` in [-180, 180). */
stock float SideQuestCart_Wrap(float angle)
{
	float wrapped = angle - 360.0 * RoundToFloor((angle + 180.0) / 360.0);
	return wrapped >= 180.0 ? wrapped - 360.0 : wrapped;
}

/** The shortest turn from `from` to `to`, in [-180, 180): -170 to 170 is -20, never 340. */
stock float SideQuestCart_AngleDiff(float from, float to)
{
	return SideQuestCart_Wrap(to - from);
}

/**
 * The cart's heading for a path going `heading`: the cart has no front (a
 * mine cart rolls either way, as a payload rolls back), so whichever end is
 * nearer `current` leads. It never spins round when the other team pushes.
 */
stock float SideQuestCart_Facing(float current, float heading)
{
	float diff = SideQuestCart_AngleDiff(current, heading);
	if (diff > 90.0 || diff < -90.0)
	{
		return SideQuestCart_Wrap(heading + 180.0);
	}
	return SideQuestCart_Wrap(heading);
}

/** One tick of turning from `current` toward `target`: `share` of the way, at most `maxStep` degrees, across -180/180. */
stock float SideQuestCart_Turn(float current, float target, float share, float maxStep)
{
	float step = SideQuestCart_AngleDiff(current, target) * share;
	if (step > maxStep)
	{
		step = maxStep;
	}
	else if (step < -maxStep)
	{
		step = -maxStep;
	}
	return SideQuestCart_Wrap(current + step);
}

/**
 * The pitch for a path going `dir` (any length) seen from a cart facing
 * `yaw`: nose up (negative) on a climb ahead, clamped to `maxPitch`. 0 on
 * the flat or for no direction.
 */
stock float SideQuestCart_Pitch(const float dir[3], float yaw, float maxPitch)
{
	float flat = SquareRoot(dir[0] * dir[0] + dir[1] * dir[1]);
	if (flat < 0.001)
	{
		return 0.0;
	}
	float pitch = -RadToDeg(ArcTangent2(dir[2], flat));
	float heading = RadToDeg(ArcTangent2(dir[1], dir[0]));
	float diff = SideQuestCart_AngleDiff(yaw, heading);
	if (diff > 90.0 || diff < -90.0)
	{
		pitch = -pitch; // the path climbs behind the cart's front
	}
	if (pitch > maxPitch)
	{
		return maxPitch;
	}
	return pitch < -maxPitch ? -maxPitch : pitch;
}
