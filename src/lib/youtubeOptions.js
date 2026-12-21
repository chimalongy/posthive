const DEFAULT_RECORDING_LOCATION = 'California, United States';

function firstDefined(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== '');
}

function parseCoordinate(value, name, min, max) {
  if (value === undefined || value === null || value === '') return { value: undefined };
  if (typeof value !== 'number' && typeof value !== 'string') {
    return { error: `${name} must be a number.` };
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || (min !== undefined && parsed < min) || (max !== undefined && parsed > max)) {
    return {
      error: min === undefined
        ? `${name} must be a finite number.`
        : `${name} must be a number between ${min} and ${max}.`,
    };
  }
  return { value: parsed };
}

function normalizeLanguage(value, name) {
  if (value === undefined) return { value: undefined };
  if (typeof value !== 'string') {
    return { error: `${name} must be a BCP-47 language code string.` };
  }
  const trimmed = value.trim();
  if (!trimmed) return { value: undefined };
  try {
    return { value: Intl.getCanonicalLocales(trimmed)[0] };
  } catch {
    return { error: `${name} must be a valid BCP-47 language code.` };
  }
}

export function parseYoutubeOptions(body) {
  const videoLanguage = firstDefined(
    body.youtube_video_language,
    body.youtubeVideoLanguage,
    body.video_language,
    body.default_language,
    body.defaultLanguage
  );
  const audioLanguage = firstDefined(
    body.youtube_audio_language,
    body.youtubeAudioLanguage,
    body.audio_language,
    body.default_audio_language,
    body.defaultAudioLanguage
  );
  const notifySubscribers = firstDefined(
    body.youtube_notify_subscribers,
    body.youtubeNotifySubscribers,
    body.notify_subscribers,
    body.notifySubscribers
  );
  const recordingDateInput = firstDefined(
    body.youtube_recording_date,
    body.youtubeRecordingDate,
    body.recording_date,
    body.recordingDate
  );
  const recordingLocationInput = firstDefined(
    body.youtube_recording_location,
    body.youtubeRecordingLocation,
    body.recording_location,
    body.recordingLocation
  );

  if (notifySubscribers !== undefined && typeof notifySubscribers !== 'boolean') {
    return { error: 'notify_subscribers must be a boolean.' };
  }
  const normalizedVideoLanguage = normalizeLanguage(videoLanguage, 'video_language');
  if (normalizedVideoLanguage.error) return { error: normalizedVideoLanguage.error };
  const normalizedAudioLanguage = normalizeLanguage(audioLanguage, 'audio_language');
  if (normalizedAudioLanguage.error) return { error: normalizedAudioLanguage.error };

  let recordingDate;
  if (recordingDateInput !== undefined && recordingDateInput !== '') {
    const date = new Date(recordingDateInput);
    if (Number.isNaN(date.getTime())) {
      return { error: 'recording_date must be a valid ISO-8601 date or datetime.' };
    }
    recordingDate = date.toISOString();
  }

  let locationDescription;
  let rawLatitude;
  let rawLongitude;
  let rawAltitude;

  if (typeof recordingLocationInput === 'string') {
    locationDescription = recordingLocationInput.trim() || undefined;
  } else if (recordingLocationInput && typeof recordingLocationInput === 'object') {
    const location = recordingLocationInput.location || recordingLocationInput;
    if (!location || typeof location !== 'object' || Array.isArray(location)) {
      return { error: 'recording_location.location must be an object.' };
    }
    locationDescription =
      recordingLocationInput.locationDescription ||
      recordingLocationInput.description ||
      undefined;
    if (locationDescription !== undefined && typeof locationDescription !== 'string') {
      return { error: 'recording_location.description must be a string.' };
    }
    locationDescription = locationDescription?.trim() || undefined;
    rawLatitude = location.latitude;
    rawLongitude = location.longitude;
    rawAltitude = location.altitude;
  } else if (recordingLocationInput !== undefined && recordingLocationInput !== null) {
    return { error: 'recording_location must be a description string or location object.' };
  }

  const latitude = parseCoordinate(rawLatitude, 'recording_location.latitude', -90, 90);
  if (latitude.error) return { error: latitude.error };
  const longitude = parseCoordinate(rawLongitude, 'recording_location.longitude', -180, 180);
  if (longitude.error) return { error: longitude.error };
  const altitude = parseCoordinate(rawAltitude, 'recording_location.altitude');
  if (altitude.error) return { error: altitude.error };

  if ((latitude.value === undefined) !== (longitude.value === undefined)) {
    return { error: 'recording_location.latitude and longitude must be provided together.' };
  }
  if (altitude.value !== undefined && latitude.value === undefined) {
    return { error: 'recording_location.altitude requires latitude and longitude.' };
  }
  if (!locationDescription && latitude.value === undefined) {
    locationDescription = DEFAULT_RECORDING_LOCATION;
  }

  const recordingDetails = {
    ...(recordingDate ? { recordingDate } : {}),
    ...(locationDescription ? { locationDescription } : {}),
    ...(latitude.value !== undefined
      ? {
          location: {
            latitude: latitude.value,
            longitude: longitude.value,
            ...(altitude.value !== undefined ? { altitude: altitude.value } : {}),
          },
        }
      : {}),
  };

  return {
    options: {
      ...(normalizedVideoLanguage.value
        ? { videoLanguage: normalizedVideoLanguage.value }
        : {}),
      ...(normalizedAudioLanguage.value
        ? { audioLanguage: normalizedAudioLanguage.value }
        : {}),
      notifySubscribers: notifySubscribers ?? true,
      ...(Object.keys(recordingDetails).length ? { recordingDetails } : {}),
    },
  };
}
