import { MobileHomeScreen } from '../src/home/MobileHomeScreen'
import { LocalModeHomeGate } from '../src/orcam/LocalModeHomeGate'

export default function HomeRoute() {
  return (
    <LocalModeHomeGate>
      <MobileHomeScreen />
    </LocalModeHomeGate>
  )
}
