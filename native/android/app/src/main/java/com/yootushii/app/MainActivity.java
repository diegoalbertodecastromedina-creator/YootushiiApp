package com.yootushii.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(YootushiiContactsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
