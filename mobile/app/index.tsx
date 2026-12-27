import { MobileHomeScreen } from '../src/home/MobileHomeScreen'
import { LocalModeHomeGate } from '../src/mcode/LocalModeHomeGate'

export default function HomeRoute() {
  return (
    <LocalModeHomeGate>
      <MobileHomeScreen />
    </LocalModeHomeGate>
  )
}
