import { ManualSource } from './ManualSource'
import { MicRecognitionSource } from './MicRecognitionSource'
import { SpotifySource } from './spotify/SpotifySource'

export const spotify = new SpotifySource()
export const manual = new ManualSource()
export const mic = new MicRecognitionSource()
export const sources = { spotify, manual, mic }
