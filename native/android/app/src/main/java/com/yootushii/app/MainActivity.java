package com.yootushii.app;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(YootushiiContactsPlugin.class);
        super.onCreate(savedInstanceState);

        // Handles Android's physical Back button and edge-swipe gesture,
        // including Android 13+ predictive back through AndroidX dispatcher.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                String currentUrl = webView != null ? webView.getUrl() : null;

                // Let the chat UI decide: conversation -> chat list -> app home.
                if (webView != null && currentUrl != null && currentUrl.contains("/chat.html")) {
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new Event('yootushiiNativeBack'));",
                        null
                    );
                    return;
                }

                // At the app home (or outside the chat page), Android Back exits normally.
                finish();
            }
        });
    }
}
