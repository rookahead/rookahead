import type { Course } from '../courses'
import { EVANS } from './evans'
import { GIUOCO } from './giuoco'
import { SCOTCH } from './scotch'

/** Every course there is, by its opening's id. Loaded with the page. */
export const COURSES: Record<string, Course> = Object.fromEntries([EVANS, GIUOCO, SCOTCH].map((c) => [c.id, c]))
