import UIKit
import Capacitor

// Запуск приложения (перенесено из Glowtrail, без Sentry).
//
// UIScene: приложения, собранные с SDK iOS 27 (Xcode 27), без сценового жизненного цикла iOS 27 не запускает
// («UIScene life cycle is required for apps built with this SDK» — приложение закрывается сразу после запуска).
// Окно с CAPBridgeViewController (Main.storyboard) создаёт SceneDelegate по UIApplicationSceneManifest в Info.plist;
// ссылки и Universal Links сцена передаёт в Capacitor, как раньше делал AppDelegate.

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    // При сценовом жизненном цикле окно принадлежит сцене; SceneDelegate кладёт его и сюда — для плагинов,
    // которые ищут окно через UIApplication.shared.delegate?.window.
    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        return true
    }

    // MARK: UIScene

    func application(_ application: UIApplication, configurationForConnecting connectingSceneSession: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default Configuration", sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        config.storyboard = UIStoryboard(name: "Main", bundle: nil)
        return config
    }

    // Без сцен (на случай старого пути запуска) — ссылки приходят сюда.
    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {

    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }
        // Окно из Main.storyboard UIKit создаёт сам (UISceneStoryboardFile); если нет — создаём вручную.
        if window == nil {
            let w = UIWindow(windowScene: windowScene)
            w.rootViewController = UIStoryboard(name: "Main", bundle: nil).instantiateInitialViewController()
            window = w
        }
        window?.makeKeyAndVisible()
        (UIApplication.shared.delegate as? AppDelegate)?.window = window

        // Приложение открыли ссылкой или Universal Link — передаём в Capacitor (App.getLaunchUrl, appUrlOpen).
        // На следующем витке главного цикла: окно уже показано, мост и плагины созданы (как в Capacitor 9).
        let urls = connectionOptions.urlContexts
        let activities = connectionOptions.userActivities.filter { $0.activityType == NSUserActivityTypeBrowsingWeb }
        if !urls.isEmpty || !activities.isEmpty {
            DispatchQueue.main.async { [weak self] in
                urls.forEach { self?.open($0) }
                activities.forEach { _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, continue: $0) { _ in } }
            }
        }
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        URLContexts.forEach(open)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, continue: userActivity) { _ in }
    }

    private func open(_ context: UIOpenURLContext) {
        var options: [UIApplication.OpenURLOptionsKey: Any] = [:]
        options[.sourceApplication] = context.options.sourceApplication
        options[.annotation] = context.options.annotation
        options[.openInPlace] = context.options.openInPlace
        _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, open: context.url, options: options)
    }
}
