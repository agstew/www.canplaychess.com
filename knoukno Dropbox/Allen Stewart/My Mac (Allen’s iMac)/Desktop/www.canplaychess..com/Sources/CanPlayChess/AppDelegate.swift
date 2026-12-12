#if canImport(UIKit)
import UIKit
import Clarity

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Note: Set ".verbose" value for "logLevel" parameter while testing to debug initialization issues.
        let clarityConfig = ClarityConfig(projectId: "zrjt082290", logLevel: .verbose)
        ClaritySDK.initialize(config: clarityConfig)
        return true
    }
}
#endif
