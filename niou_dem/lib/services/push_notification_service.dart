import 'dart:async';
import 'dart:convert';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import '../core/events/data_refresh.dart';
import '../core/theme/app_colors.dart';
import 'notification_repository.dart';

/// Handler de messages FCM en arrière-plan (doit être une fonction top-level).
@pragma('vm:entry-point')
Future<void> firebaseMessagingBackgroundHandler(RemoteMessage message) async {
  if (kDebugMode) {
    debugPrint('[FCM Background] ${message.messageId}: ${message.notification?.title}');
  }
}

/// Service complet de notifications push et système :
/// - Demande de permission système (Android 13+ et iOS)
/// - Enregistrement du token FCM sur le backend
/// - Réception et affichage des notifications en foreground via flutter_local_notifications
/// - Une seule source d'affichage : FCM (le système en arrière-plan, l'app au
///   premier plan). L'ancien poller de l'API doublait chaque notification.
/// - Gestion du tap sur notification (redirection automatique vers le chat ou le trajet)
class PushNotificationService {
  static final PushNotificationService _instance = PushNotificationService._();
  factory PushNotificationService() => _instance;
  PushNotificationService._();

  final FirebaseMessaging _messaging = FirebaseMessaging.instance;
  final FlutterLocalNotificationsPlugin _localNotifications =
      FlutterLocalNotificationsPlugin();
  final NotificationRepository _repository = NotificationRepository();

  bool _initialized = false;
  bool _initialMessageHandled = false;
  final List<StreamSubscription<dynamic>> _subscriptions = [];

  /// Canal Android pour les notifications Bokkoo (identifiant d'origine
  /// conservé : Android garde les réglages que l'utilisateur y a faits).
  static const _androidChannel = AndroidNotificationChannel(
    'fojem_notifications',
    'Notifications Bokkoo',
    description: 'Notifications de réservation, messagerie et système',
    importance: Importance.high,
    playSound: true,
    enableVibration: true,
  );

  /// Callback appelé quand l'utilisateur tape sur une notification.
  void Function(Map<String, dynamic> data)? onNotificationTap;

  /// Initialise le service pour l'utilisateur connecté.
  Future<void> initialize(String userId) async {
    if (_initialized) return;
    _initialized = true;

    // 1. Configurer flutter_local_notifications et demander permissions
    await _setupLocalNotifications();

    // 2. Permission FCM
    try {
      final settings = await _messaging.requestPermission(
        alert: true,
        badge: true,
        sound: true,
        criticalAlert: false,
        provisional: false,
      );

      if (kDebugMode) {
        debugPrint('[Push] Status permission: ${settings.authorizationStatus}');
      }
    } catch (e) {
      if (kDebugMode) debugPrint('[Push] Erreur permission: $e');
    }

    // 3. Récupérer et enregistrer le token FCM
    try {
      final token = await _messaging.getToken();
      if (token != null) {
        if (kDebugMode) debugPrint('[Push] Token FCM: $token');
        await _repository.registerFcmToken(token);
      }

      // Écouter le renouvellement du token
      _subscriptions.add(_messaging.onTokenRefresh.listen((newToken) {
        if (kDebugMode) debugPrint('[Push] Token FCM renouvelé');
        _repository.registerFcmToken(newToken);
      }));
    } catch (e) {
      if (kDebugMode) debugPrint('[Push] Erreur token FCM: $e');
    }

    // 4. Écouter les messages FCM en foreground
    _subscriptions.add(FirebaseMessaging.onMessage.listen(_handleForegroundMessage));

    // 5. Écouter les taps sur notifications FCM
    _subscriptions.add(FirebaseMessaging.onMessageOpenedApp.listen(_handleNotificationTap));

    // 6. Vérifier si l'app a été lancée par un tap sur notif FCM — une seule
    // fois par lancement, sinon une reconnexion rejouerait cette notification.
    final firstLaunch = !_initialMessageHandled;
    _initialMessageHandled = true;
    final initialMessage = firstLaunch ? await _messaging.getInitialMessage() : null;
    if (initialMessage != null) {
      _handleNotificationTap(initialMessage);
    } else if (firstLaunch) {
      await _openLaunchingLocalNotification();
    }
  }

  /// Notification affichée par l'app au premier plan, puis touchée une fois
  /// l'app fermée : elle relance l'app sans passer par FCM.
  Future<void> _openLaunchingLocalNotification() async {
    try {
      final launch = await _localNotifications.getNotificationAppLaunchDetails();
      final payload = launch?.notificationResponse?.payload;
      if (launch?.didNotificationLaunchApp != true || payload == null || payload.isEmpty) return;
      onNotificationTap?.call(jsonDecode(payload) as Map<String, dynamic>);
    } catch (_) {
      // Pas de page à ouvrir : l'app démarre normalement.
    }
  }

  /// Configure flutter_local_notifications pour Android et iOS.
  Future<void> _setupLocalNotifications() async {
    final androidPlugin =
        _localNotifications.resolvePlatformSpecificImplementation<
            AndroidFlutterLocalNotificationsPlugin>();

    await androidPlugin?.createNotificationChannel(_androidChannel);
    try {
      await androidPlugin?.requestNotificationsPermission();
    } catch (_) {}

    const androidSettings = AndroidInitializationSettings('@drawable/ic_notification');
    const iosSettings = DarwinInitializationSettings(
      requestAlertPermission: true,
      requestBadgePermission: true,
      requestSoundPermission: true,
    );

    await _localNotifications.initialize(
      settings: const InitializationSettings(
        android: androidSettings,
        iOS: iosSettings,
      ),
      onDidReceiveNotificationResponse: (response) {
        DataRefresh.instance.notify();
        if (response.payload != null && response.payload!.isNotEmpty) {
          try {
            final data = jsonDecode(response.payload!) as Map<String, dynamic>;
            onNotificationTap?.call(data);
          } catch (_) {}
        }
      },
    );
  }

  /// Affiche une notification système dans la barre d'état Android.
  Future<void> showSystemNotification({
    required int id,
    required String title,
    required String body,
    Map<String, dynamic>? payload,
  }) async {
    try {
      await _localNotifications.show(
        id: id,
        title: title,
        body: body,
        notificationDetails: NotificationDetails(
          android: AndroidNotificationDetails(
            _androidChannel.id,
            _androidChannel.name,
            channelDescription: _androidChannel.description,
            importance: Importance.high,
            priority: Priority.high,
            icon: '@drawable/ic_notification',
            color: AppColors.brand,
            playSound: true,
            enableVibration: true,
          ),
          iOS: const DarwinNotificationDetails(
            presentAlert: true,
            presentBadge: true,
            presentSound: true,
          ),
        ),
        payload: payload != null ? jsonEncode(payload) : null,
      );
    } catch (e) {
      if (kDebugMode) debugPrint('[Push] Erreur affichage notification locale: $e');
    }
  }

  /// Affiche une notification système quand un message FCM arrive au premier plan.
  void _handleForegroundMessage(RemoteMessage message) {
    // Une réservation, un message… a changé : les écrans ouverts se mettent à jour.
    DataRefresh.instance.notify();
    final notification = message.notification;
    if (notification == null) return;

    if (kDebugMode) {
      debugPrint('[Push] Foreground FCM: ${notification.title} — ${notification.body}');
    }

    // Même identifiant que la notification en base : jamais affichée deux fois.
    final notificationId = message.data['notification_id']?.toString();
    showSystemNotification(
      id: (notificationId ?? message.messageId ?? notification.title).hashCode,
      title: notification.title ?? 'Bokkoo',
      body: notification.body ?? '',
      payload: message.data,
    );
  }

  /// Quand l'utilisateur tape sur une notification FCM.
  void _handleNotificationTap(RemoteMessage message) {
    DataRefresh.instance.notify();
    if (kDebugMode) {
      debugPrint('[Push] Tap notif FCM: ${message.data}');
    }
    onNotificationTap?.call(message.data);
  }

  /// Réinitialise pour le prochain login / logout.
  void reset() {
    _initialized = false;
    // Désabonne les flux FCM pour qu'un nouveau login ne les double pas.
    // `onNotificationTap` est conservé : il est posé une seule fois au
    // lancement de l'app et doit survivre à une déconnexion/reconnexion.
    for (final sub in _subscriptions) {
      sub.cancel();
    }
    _subscriptions.clear();
  }
}
