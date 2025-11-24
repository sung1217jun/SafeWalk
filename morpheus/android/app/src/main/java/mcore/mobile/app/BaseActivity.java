package mcore.mobile.app;

import android.content.Intent;
import android.net.Uri;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebViewClient;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;

import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;

import m.client.android.library.core.customview.MPWebView;
import m.client.android.library.core.utils.Logger;
import m.client.android.library.core.view.MainActivity;

public class BaseActivity extends MainActivity implements CustomWebChromeClient.PermissionHost {

    private PermissionRequest pendingWebPermission;

    @Override
    public void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setFlags(
                WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
                WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED);
    }

    // ===== PermissionHost 구현 =====
    @Override
    public void setPendingWebPermission(PermissionRequest req) {
        this.pendingWebPermission = req;
    }

    @Override
    public PermissionRequest getPendingWebPermission() {
        return pendingWebPermission;
    }

    @Override
    public BaseActivity getHostActivity() {
        return this;
    }
    // ==============================

    protected MPWebView setWebView() {
        MPWebView mpWebView = super.setWebView();
        mpWebView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        WebSettings settings = mpWebView.getSettings();
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        mpWebView.setWebChromeClient(new CustomWebChromeClient(this, getCurrentWNInterfaceManager().getInterfaceJS()));

        mpWebView.setWebViewClient(new WebViewClient() {

            private boolean handleUrl(WebView view, String url) {
                // tel: 스킴 처리
                if (url != null && url.startsWith("tel:")) {
                    Intent tel = new Intent(Intent.ACTION_DIAL, Uri.parse(url));
                    BaseActivity.this.startActivity(tel);
                    return true;
                }

                // 기존 localhost 리다이렉트 처리
                if (url != null && url.startsWith("http://localhost:8080")) {
                    String newUrl = url.replace("http://localhost:8080", "http://127.0.0.1:8080");
                    view.loadUrl(newUrl);
                    return true;
                }

                // 그 외에는 웹뷰가 기본 처리하도록 함
                return false;
            }

            // For main frame navigation (clicks, redirects)
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handleUrl(view, request.getUrl().toString());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleUrl(view, url);
            }
        });

        return mpWebView;
    }

    /**
     * WebView가 시작 될 때 호출되는 함수
     */
    @Override
    public void onPageStarted(WebView view, String url, Bitmap favicon) {
        super.onPageStarted(view, url, favicon);
    }

    /**
     * WebView 내 컨텐츠가 로드되고 난 후 호출되는 함수
     */
    @Override
    public void onPageFinished(WebView view, String url)  {
        super.onPageFinished(view, url);
    }

    // 런타임 권한 결과 처리: 여기서만 grant/deny
    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions,
                                           @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);

        if (requestCode == REQ_CODE_MEDIA) {
            boolean allGranted = true;
            for (int r : grantResults) {
                allGranted &= (r == PackageManager.PERMISSION_GRANTED);
            }

            if (pendingWebPermission != null) {
                if (allGranted) {
                    Logger.e("(onRequestPermissionsResult) all granted → web grant");
                    try {
                        pendingWebPermission.grant(pendingWebPermission.getResources());
                    } catch (Throwable t) {
                        Logger.e("grant failed: " + t.getMessage());
                        pendingWebPermission.deny();
                    }
                } else {
                    Logger.e("(onRequestPermissionsResult) denied → web deny");
                    pendingWebPermission.deny();
                }
                pendingWebPermission = null;
            }
        }
    }


}